from flask import Flask, request, render_template, jsonify
from groq import Groq
import PyPDF2
import os

app    = Flask(__name__)
app.config['SEND_FILE_MAX_AGE_DEFAULT'] = 31536000
client = Groq(api_key=os.environ.get("GROQ_API_KEY"))

def extract_text(file):
    reader = PyPDF2.PdfReader(file)
    return "".join(page.extract_text() or "" for page in reader.pages)

def summarize(text, length, model):
    prompts = {
        "Short":    "Summarize in 3-5 sentences only.",
        "Medium":   "Summarize clearly in 2-3 paragraphs.",
        "Detailed": "Write a detailed summary covering all key points and sections."
    }
    res = client.chat.completions.create(
        model=model,
        messages=[{"role": "user", "content": f"{prompts[length]}\n\nDocument:\n{text[:8000]}"}],
        max_tokens=1024
    )
    return res.choices[0].message.content

def sentiment(text, model):
    res = client.chat.completions.create(
        model=model,
        messages=[{"role": "user", "content": f"""Analyze the sentiment of this document. Reply in exactly this format:
Overall: [Positive/Negative/Neutral/Mixed]
Score: [X/10]
Tone: [describe tone]
Emotions: [list emotions]
Reason: [one line explanation]

Document: {text[:4000]}"""}],
        max_tokens=300
    )
    return res.choices[0].message.content

@app.route("/")
def index():
    return render_template("index.html")

@app.route("/analyze", methods=["POST"])
def analyze():
    if "pdf" not in request.files:
        return jsonify({"error": "No file uploaded"}), 400

    file   = request.files["pdf"]
    length = request.form.get("length", "Medium")
    model  = request.form.get("model", "llama-3.3-70b-versatile")

    if not file.filename.endswith(".pdf"):
        return jsonify({"error": "Please upload a PDF file"}), 400

    try:
        text = extract_text(file)
        if not text.strip():
            return jsonify({"error": "Could not extract text from this PDF"}), 400

        return jsonify({
            "summary":   summarize(text, length, model),
            "sentiment": sentiment(text, model)
        })
    except Exception as e:
        return jsonify({"error": str(e)}), 500

if __name__ == "__main__":
    app.run(debug=False, host="0.0.0.0", port=int(os.environ.get("PORT", 5000)))   #streamlit run app.py