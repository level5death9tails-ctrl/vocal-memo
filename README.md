# Multi-Agent Debate App

## Setup

1. Create a virtual environment.
2. Install dependencies:
   ```bash
   pip install -r requirements.txt
   ```
3. Copy `.env.example` to `.env` and set `GOOGLE_API_KEY` if you want server-side defaults.
4. Run:
   ```bash
   streamlit run app/main.py
   ```

## Notes

- The app is designed to accept the API key from the UI at runtime.
- The Gemini model target is `gemini-3.1-flash-lite-preview`.

