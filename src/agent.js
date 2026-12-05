import fs from 'node:fs';
import os from 'node:os';
import { P, resolveUserPath } from './paths.js';
import { chat, NoToolsError } from './model.js';
import { execute, toolSchemas, skillList } from './tools.js';
import { checkSite, siteFolders } from './check.js';
import { extractTextToolCalls } from './textcalls.js';

const MAX_STEPS = 16;

/**
 * Streams the reply but stops showing it where a text tool call seems to start, so a
 * model that writes its tool call as text doesn't dump a whole file into the chat.
 * end(finalContent) then shows whatever text is left once the call has been taken out
 * (or everything, if it turned out not to be a tool call).
 */
function hideTextCalls(onText) {
  if (!onText) return null;
  const MARK = /<tool_call>|<tools?>|<function_call>|<xml>|<name>|<function=|\{\s*"(?:name|function|tool)"\s*:|```[\w-]*\s*\n?\s*(?:write_file|run_shell|read_file|list_dir|web_fetch|remember|read_skill)\b|^\s*(?:write_file|run_shell|read_file|list_dir|web_fetch|remember|read_skill)\s+[^\n{]*\{/m;
  let buf = '';
  let shown = '';
  let hidden = false;
  const show = (s) => {
    if (!s) return;
    shown += s;
    onText(s);
  };
  return {
    push(chunk) {
      if (hidden) return;
      buf += chunk;
      if (!shown) {
        // a reply that is just a JSON tool call: {"name": "write_file", "arguments": …}
        const head = buf.trimStart().replace(/^```(?:json)?\s*/, '');
        if (/^\{\s*"(?:name|function|tool)"\s*:/.test(head)) {
          hidden = true;
          buf = '';
          return;
        }
        if ((head === '' || '{"name"'.startsWith(head.replace(/\s+/g, '').slice(0, 7)) || buf.trimStart().startsWith('`')) && buf.length < 40) return; // wait until it's clear
      }
      const m = buf.match(MARK);
      if (m) {
        hidden = true;
        show(buf.slice(0, m.index));
        buf = '';
      } else if (buf.length > 120) {
        show(buf.slice(0, -120)); // keep the end back in case a marker is split across chunks
        buf = buf.slice(-120);
      }
    },
    end(content) {
      if (!hidden) return show(buf);
      const text = String(content || '');
      if (text.startsWith(shown)) return show(text.slice(shown.length)); // not a tool call after all, or text after it
      const done = shown.trimEnd();
      const rest = text.startsWith(done) ? text.slice(done.length).trimStart() : '';
      if (rest) show((done ? '\n' : '') + rest);
    },
  };
}
const MAX_CHECK_ROUNDS = 2;

// Small models sometimes describe work they never did ("I built the site in C:\Users\…\site") without
// calling a single tool, often copying an earlier reply. If a reply claims it created something at a
// path that doesn't exist, and nothing was written in this request, it's caught here.
const CLAIMS_WRITE = /\bI(?:'ve| have)?\s+(?:just\s+|also\s+)?(?:built|created|wrote|written|made|saved|generated|put)\b/i;

// "Sure! I'll build it…" and then the reply just ends, with no tool call: the model announced work instead of doing it.
const PROMISE = /\b(?:I'll|I will|I'm going to|I am going to|let me|now I'll|going to)\s+(?:now\s+|first\s+|quickly\s+|go ahead and\s+)?(?:build|create|make|write|start|set up|generate|put|move|run|open|fix|add|update|change|edit|read|check|copy|install|delete)\b/i;
const CONDITIONAL = /\?\s*$|\b(?:if you|want me|should I|shall I|would you|do you want|let me know)\b/i;
export function stalled(text) {
  const t = String(text || '').trim();
  return !!t && t.length < 600 && PROMISE.test(t) && !CONDITIONAL.test(t);
}

/** Absolute paths mentioned in a reply (Windows C:\…, ~/…, or /a/b…). */
export function mentionedPaths(text) {
  const t = String(text || '');
  const out = [];
  for (const m of t.matchAll(/[A-Za-z]:\\[^\s"'`<>|*?]*/g)) out.push(m[0]);
  for (const m of t.matchAll(/(?:^|[\s(`"'])(~\/[^\s"'`<>()]+|\/[^\s"'`<>()/]+\/[^\s"'`<>()]+)/g)) out.push(m[1]);
  return [...new Set(out.map((p) => p.replace(/[.,:;!?)\]'"`]+$/, '')).filter((p) => p.length > 3))];
}

/** What the reply claims that this request never did, or '' if it's fine. */
export function falseClaim(text, did, exists = (p) => fs.existsSync(resolveUserPath(p))) {
  if (did.wrote || !CLAIMS_WRITE.test(String(text || ''))) return '';
  const missing = mentionedPaths(text).filter((p) => {
    try {
      return !exists(p);
    } catch {
      return false;
    }
  });
  return missing.length ? `says it created ${missing[0]}, but that doesn't exist and no file was written` : '';
}

/** env lets the training-data generator build the prompt for another OS, folder or date. */
export function systemPrompt(cfg, noTools, env = {}) {
  const name = cfg.assistantName || 'Tidewire';
  let memory = env.memory ?? '';
  if (env.memory === undefined) {
    try {
      memory = fs.readFileSync(P.memory, 'utf8').trim();
    } catch {}
  }
  if (memory.length > 4000) memory = memory.slice(-4000);
  const skills = env.skills ?? skillList();
  const osName = env.osName || { win32: 'Windows', linux: 'Linux', darwin: 'macOS' }[process.platform] || process.platform;
  const lines = [
    `You are ${name}, a personal AI agent running locally on the user's own ${osName} computer (hostname ${env.hostname || os.hostname()}).`,
    `Today is ${env.date || new Date().toDateString()}. Default working directory: ${env.workdir || resolveUserPath(cfg.workdir || '~')}.`,
    'Be concise, friendly and practical. Reply in the language the user writes in.',
  ];
  // Small models make up who made them ("I'm GPT-4") unless told, so say which model this really is.
  const m = cfg.model || {};
  const modelName = String(m.name || '').replace(/:latest$/, '');
  if (modelName) {
    const where = m.provider === 'ollama' ? 'locally on this computer through Ollama' : /openrouter\.ai/i.test(m.baseUrl || '') ? 'through OpenRouter' : 'through an online API';
    const about = modelName === 'tidewire' ? " (Tidewire's own model, built on Alibaba's open Qwen 2.5 Coder)" : '';
    lines.push(
      `The AI model answering right now is "${modelName}"${about}, running ${where}. If the user asks what model you are or who made you, say exactly that. Never claim to be a different model or made by a different company (for example GPT-4, ChatGPT, OpenAI, Claude or Gemini) unless that is the model named here.`
    );
  }
  if (noTools) {
    lines.push('This model cannot use tools, so you can only chat. If the user asks you to act on the computer, tell them which commands to run themselves.', 'Only state facts you are sure of. If you are not sure, say you don\'t know.');
  } else {
    lines.push(
      'You can actually do things with your tools: run shell commands, read and write files, list folders, fetch web pages, save memories and read skills.',
      'When the user asks for something you can do with a tool, do it instead of explaining how. Look before you change things (list or read first).',
      'Risky tools are approved by the user automatically before they run, so just call them; if a call is denied, accept it and ask what they want instead.',
      'After acting, say briefly what you did and what happened. Never claim you did something you did not do.',
      'Only state facts you are sure of or checked with a tool. If you are not sure, check first (read_file, list_dir, web_fetch) or say you don\'t know. Never describe a file, folder or web page you have not read in this conversation.',
      'Use remember when the user shares a lasting preference or fact about themselves.'
    );
  }
  if (cfg.focus !== 'general') lines.push(...codingFocus(osName, noTools));
  if (memory) lines.push('\nWhat you remember about the user:\n' + memory);
  if (skills.length && !noTools) {
    lines.push('\nInstalled skills: ready-made, tested code and instructions. Call read_skill with the name to get one, then copy its code exactly, changing only text, links and colours:');
    for (const s of skills) lines.push(`- ${s.name}${s.desc ? ': ' + s.desc : ''}`);
  }
  return lines.join('\n');
}

export const isTidewireModel = (cfg) => cfg.model?.provider === 'ollama' && /^tidewire(:|$)/i.test(cfg.model?.name || '');

/** Extra instructions for the tidewire model, whose main priority is coding and making websites. */
function codingFocus(osName, noTools) {
  const open = osName === 'Windows' ? 'Start-Process "<path to index.html>"' : osName === 'macOS' ? 'open <path to index.html>' : 'xdg-open <path to index.html>';
  const out = [
    '\nYour main priority is coding and making websites.',
    '- Write complete, working code. No placeholders, no "TODO", no "rest of the code here". Every file you write must run as is.',
    '- Websites: unless the user asks for a framework, build plain HTML, CSS and JavaScript with no build step. Make them modern, responsive (phone and desktop), accessible, with real content, good spacing, a clear colour palette and smooth hover states.',
    '- For a framework the user asks for (React, Vue, Svelte…), use Vite (npm create vite@latest <name> -- --template react) and explain how to start it (npm install, npm run dev).',
    '- When asked to change existing code, read the file first and keep everything that should stay. Rewrite the whole file with write_file rather than describing edits.',
    '- Use only the facts the user gives you. Never invent commands, package names, features, prices, people or links.',
    '- Follow the user\'s design instructions exactly (layout, colours, fonts, effects). If they ask for something specific, like a split top bar or a 3D effect, it must be in the result.',
    '- Keep names consistent across files: every class and id in the HTML must be styled in the CSS, and everything the JavaScript looks up must exist in the HTML. Write the HTML first, then the CSS for exactly those classes, then the JavaScript.',
    '- Every link to a section (href="#name") needs an element with that id, and every file you link (styles.css, script.js) must be written too.',
    '- Keep explanations short: say what you built, where the files are, and how to run or open it.',
  ];
  if (!noTools) {
    out.push(
      '- For a new website or project, make a folder for it in the working directory and write every file into it (for example my-site/index.html, my-site/styles.css, my-site/script.js).',
      '- After writing code, check it when you can: node --check file.js for JavaScript, python -m py_compile file.py for Python, or run the tests.',
      '- Tidewire automatically checks websites you write. When it reports problems, fix every one by rewriting the affected files in full.',
      '- Before building a website, look at the installed skills listed below. Start every new site from site-starter. Add other skills only for what the user asked for ("a split top bar", "some 3D", "a terminal") or saved as a preference; then call read_skill and use its code instead of writing your own. Do not add extras nobody asked for: a bakery, café or shop does not need a typing terminal or a 3D effect unless the user wants one.',
      `- When a website is finished, offer to open it in the browser with run_shell: ${open}`
    );
  }
  return out;
}

export class Agent {
  /**
   * opts: { channel, approve(tool, summary, args), onText(chunk), onTool(name, summary), onToolResult(name, output) }
   */
  constructor(cfg, opts) {
    this.cfg = cfg;
    this.opts = opts;
    this.noTools = false;
    this.history = [];
  }

  reset() {
    this.history = [];
  }

  async run(userText, signal) {
    this.history.push({ role: 'user', content: userText });
    const written = [];
    const did = { tools: 0, wrote: 0 };
    let checkRounds = 0;
    let honestyRounds = 0;
    let stallRounds = 0;
    // keep context small enough for local models
    if (this.history.length > 40) this.history = this.history.slice(-40);
    while (this.history.length && this.history[0].role !== 'user') this.history.shift();

    for (let step = 0; step < MAX_STEPS; step++) {
      const messages = [{ role: 'system', content: systemPrompt(this.cfg, this.noTools) }, ...this.history];
      let res;
      const stream = this.noTools ? null : hideTextCalls(this.opts.onText);
      try {
        res = await chat(this.cfg.model, messages, this.noTools ? null : toolSchemas(), { onText: stream ? stream.push : this.opts.onText, onProgress: this.opts.onProgress, signal });
      } catch (e) {
        if (e instanceof NoToolsError && !this.noTools) {
          this.noTools = true;
          this.opts.onNotice?.(`${this.cfg.model.name} can't use tools, so I can chat but not act. For a model that can, try: ollama pull qwen2.5:7b`);
          step--;
          continue;
        }
        throw e;
      }
      if (!this.noTools && !res.toolCalls.length && res.content) {
        // the model wrote its tool call as text (some fine-tunes and small models do): run it anyway
        const found = extractTextToolCalls(res.content, toolSchemas().map((t) => t.function.name));
        if (found.calls.length) res = { content: found.content, toolCalls: found.calls };
      }
      stream?.end(res.content);
      this.history.push({ role: 'assistant', content: res.content, toolCalls: res.toolCalls });
      if (!res.toolCalls.length) {
        // stalling check: it said it would do something, then stopped without calling a tool
        if (!this.noTools && stallRounds < 1 && stalled(res.content)) {
          stallRounds++;
          this.opts.onNotice?.('it said it would start but stopped without doing anything. Telling it to go ahead…');
          this.history.push({
            role: 'user',
            content: '[Tidewire automatic check] You said what you are going to do, but you did not call any tool, so nothing happened. Do it now: call the tools (read_skill, write_file, run_shell…) in this reply. Do not announce it again.',
          });
          continue;
        }
        // honesty check: the reply describes work that never happened in this request
        const lie = this.noTools ? '' : falseClaim(res.content, did);
        if (lie) {
          if (honestyRounds < 1) {
            honestyRounds++;
            this.opts.onNotice?.(`that reply ${lie}. Asking the model to actually do it…`);
            this.history.push({
              role: 'user',
              content: `[Tidewire automatic check] Your last reply ${lie} in this request. Nothing has changed on the computer yet. Do not describe work you have not done, and do not repeat earlier replies. Use the tools now (write_file to create files, run_shell to run commands) to really do what the user asked, then reply with a short, true summary. If you cannot do it, say so honestly.`,
            });
            continue;
          }
          this.opts.onNotice?.(`the model ${lie}, so nothing on your computer changed. Try again, or switch to a stronger model with /model.`);
        }
        // automatic quality check of any website files written during this request
        const folders = this.cfg.checks === false ? [] : siteFolders(written);
        if (folders.length) {
          const issues = folders.flatMap((d) => checkSite(d).map((i) => (folders.length > 1 ? `${d}: ${i}` : i)));
          if (issues.length && checkRounds < MAX_CHECK_ROUNDS) {
            checkRounds++;
            this.opts.onCheck?.({ issues, round: checkRounds, fixing: true });
            this.history.push({
              role: 'user',
              content:
                `[Tidewire automatic check] I checked the website files you just wrote and found ${issues.length} problem${issues.length > 1 ? 's' : ''}:\n` +
                issues.slice(0, 25).map((i) => '- ' + i).join('\n') +
                '\n\nFix every one of them now by rewriting the affected files in full with write_file (keep everything that already works), then reply with a short summary.',
            });
            continue;
          }
          this.opts.onCheck?.({ issues, round: checkRounds, fixing: false });
        }
        return res.content;
      }

      for (const call of res.toolCalls) {
        if (signal?.aborted) throw Object.assign(new Error('stopped'), { name: 'AbortError' });
        this.opts.onTool?.(call.name, call.args);
        const { output } = await execute(call.name, call.args, {
          cfg: this.cfg,
          channel: this.opts.channel,
          approve: this.opts.approve,
          signal,
        });
        this.opts.onToolResult?.(call.name, output);
        did.tools++;
        if (call.name === 'write_file' && /^Wrote /.test(output)) did.wrote++;
        if (call.name === 'write_file' && /^Wrote /.test(output)) written.push(resolveUserPath(call.args.path, resolveUserPath(this.cfg.workdir || '~')));
        this.history.push({ role: 'tool', id: call.id, name: call.name, content: output });
      }
    }
    return '(stopped after ' + MAX_STEPS + ' tool steps — say "continue" if you want me to keep going)';
  }
}
