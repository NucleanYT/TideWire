# Training the Tidewire model

The `tidewire` model is Qwen 2.5 Coder fine-tuned on Tidewire's own conversations, so coding and making websites come first.

**Train it for free on Google Colab:**
[Open the notebook in Colab](https://colab.research.google.com/github/NucleanYT/tidewire/blob/main/training/train-tidewire.ipynb)

1. Runtime → Change runtime type → **T4 GPU**
2. Key icon → add a secret named `HF_TOKEN` with your Hugging Face *write* token, turn on notebook access
3. Runtime → **Run all** (about 2½ hours; keep the tab open the whole time)

It uploads a GGUF to `https://huggingface.co/<you>/tidewire-coder-7b-GGUF`, which Ollama can run directly.

## Files

| File | What it is |
| --- | --- |
| `train-tidewire.ipynb` | The Colab notebook (Unsloth + LoRA, exports GGUF Q4_K_M) |
| `tidewire-coder.jsonl` | The training data: one conversation per line, Hugging Face chat format with tool calls |
| `make-dataset.mjs` | Rebuilds the data: `node training/make-dataset.mjs` |
| `sites.mjs` | Website templates used in the examples (all complete and working) |
| `agentic.mjs` | Version 2: moving/opening files with run_shell, saying no to made-up tools, checking before claiming work, which model it is, recovering from errors, editing sites, writing and fixing small programs |
| `skillsites.mjs` | Version 2: websites built from the installed skills (read_skill → write_file) |
| `conversations.mjs` | Hand-written coding Q&A, bug fixes, personality and safety examples |

The data uses Tidewire's real system prompt and tool definitions, so the model is trained on exactly what it sees at runtime. Every JavaScript file in it passes `node --check`.
