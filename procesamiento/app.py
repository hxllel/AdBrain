from flask import Flask, request, jsonify
from flask_cors import CORS 
import traceback 
import json 
from algoritmo import keyword_weights, generador_markov

app = Flask(__name__)

CORS(app)

@app.route("/health", methods=["GET"])
def health():
    return jsonify({"status": "ok"}), 200 

@app.route("/keywords", methods=["POST"])
def keywords(): 
    try:
        data = request.get_json()
        giro = data["giro"]
        descripcion = data["descripcion"]
        top_k = int(data.get("top_k", 10))
        threshold = float(data.get("threshold", 0.0))

        keywords = keyword_weights(giro, descripcion, top_k=top_k, threshold=threshold)
        print(generador_markov(giro, descripcion))
        
        return jsonify({"keywords": keywords}), 200
    
    except Exception as e:
        traceback.print_exc()
        return jsonify({"error": str(e)}), 500

if __name__ == "__main__":
    app.run(host = '0.0.0.0', port = 5000, debug = True)