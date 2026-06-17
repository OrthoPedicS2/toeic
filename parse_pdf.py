import fitz
import json
import re
import os
from kiwipiepy import Kiwi

def parse_pdf():
    pdf_path = r"C:\Users\Lee\Desktop\CLI\초급토익 기말\예문 학습_260617_164421.pdf"
    
    if not os.path.exists(pdf_path):
        print(f"Error: PDF file not found at {pdf_path}")
        return
        
    doc = fitz.open(pdf_path)
    print(f"Opened PDF with {len(doc)} pages.")
    
    # Initialize Kiwi spacing corrector
    kiwi = Kiwi()
    all_sentences = []
    
    for page_num in range(len(doc)):
        page = doc[page_num]
        
        # 1. Extract underlines
        drawings = page.get_drawings()
        underlines = []
        for d in drawings:
            r = d["rect"]
            if r.y1 - r.y0 < 3 and r.x1 - r.x0 > 5:
                if r.x1 - r.x0 < page.rect.width - 50:
                    underlines.append(r)
        
        underlines.sort(key=lambda r: (r.y0, r.x0))
        
        # 2. Extract text blocks using rawdict
        raw_dict = page.get_text("rawdict")
        blocks = raw_dict["blocks"]
        blocks.sort(key=lambda b: b["bbox"][1])
        
        category = "Unknown"
        lines_data = []
        
        for b in blocks:
            if "lines" not in b:
                continue
            for line in b["lines"]:
                y_coord = line["bbox"][1]
                line_text = ""
                line_chars = []
                font_name = ""
                font_size = 0
                for span in line["spans"]:
                    span_chars = span.get("chars", [])
                    span_text = span.get("text", "".join(c["c"] for c in span_chars))
                    line_text += span_text
                    line_chars.extend(span_chars)
                    if not font_name:
                        font_name = span["font"]
                        font_size = span["size"]
                
                lines_data.append({
                    "y": y_coord,
                    "text": line_text,
                    "chars": line_chars,
                    "font": font_name,
                    "size": font_size
                })
                
        lines_data.sort(key=lambda l: l["y"])
        
        # Group lines
        combined_items = []
        current_item = None
        
        for l in lines_data:
            text = l["text"].strip()
            if not text or text == "기본단어다지기" or text == "예문" or re.match(r"^\d+$", text):
                continue
            if l["size"] > 20:
                category = text
                continue
                
            is_english = any(c.isalpha() and ord(c) < 128 for c in text)
            item_type = "english" if is_english else "korean"
            
            if current_item and current_item["type"] == item_type:
                current_item["text"] += " " + text
                current_item["chars"].extend(l["chars"])
            else:
                if current_item:
                    combined_items.append(current_item)
                current_item = {
                    "type": item_type,
                    "text": text,
                    "chars": l["chars"],
                    "y": l["y"]
                }
        if current_item:
            combined_items.append(current_item)
            
        # Pair English and Korean
        pairs = []
        for i in range(len(combined_items)):
            item = combined_items[i]
            if item["type"] == "english":
                translation = ""
                if i + 1 < len(combined_items) and combined_items[i+1]["type"] == "korean":
                    translation = combined_items[i+1]["text"]
                pairs.append({
                    "english": item["text"],
                    "korean": translation,
                    "chars": item["chars"],
                    "category": category,
                    "page": page_num + 1
                })
                
        # Find underlines for each pair
        for p in pairs:
            underlined_words = []
            current_underlined = []
            
            for c in p["chars"]:
                c_char = c["c"]
                c_bbox = fitz.Rect(c["bbox"])
                
                is_underlined = False
                for ur in underlines:
                    y_dist = abs(ur.y0 - c_bbox.y1)
                    x_overlap = max(0, min(ur.x1, c_bbox.x1) - max(ur.x0, c_bbox.x0))
                    c_width = c_bbox.x1 - c_bbox.x0
                    
                    if y_dist < 6 and x_overlap > 0.1 * c_width:
                        is_underlined = True
                        break
                
                if is_underlined:
                    current_underlined.append(c_char)
                else:
                    word_str = "".join(current_underlined).strip()
                    word_str = re.sub(r"^[^\w]+|[^\w]+$", "", word_str)
                    if word_str and len(word_str) > 1:
                        if word_str not in underlined_words:
                            underlined_words.append(word_str)
                    current_underlined = []
            
            # Final check
            word_str = "".join(current_underlined).strip()
            word_str = re.sub(r"^[^\w]+|[^\w]+$", "", word_str)
            if word_str and len(word_str) > 1:
                if word_str not in underlined_words:
                    underlined_words.append(word_str)
            
            # Post-processing sentence text to clean extra spaces
            eng_cleaned = re.sub(r'\s+', ' ', p["english"]).strip()
            kor_cleaned = re.sub(r'\s+', ' ', p["korean"]).strip()
            
            # Clean underlines list (make sure they actually appear in the sentence)
            cleaned_underlines = []
            for u in underlined_words:
                if u.lower() in eng_cleaned.lower():
                    cleaned_underlines.append(u)
            
            # Spacing Correction for Korean translation (using Kiwi)
            if kor_cleaned:
                parts = kor_cleaned.split('/')
                # Run kiwi.space() on each part and join back with a clean slash separator
                corrected_parts = [kiwi.space(part.strip()) for part in parts if part.strip()]
                kor_spaced = " / ".join(corrected_parts)
            else:
                kor_spaced = ""
            
            all_sentences.append({
                "id": len(all_sentences) + 1,
                "category": p["category"],
                "page": p["page"],
                "english": eng_cleaned,
                "korean": kor_spaced,
                "underlines": cleaned_underlines
            })
            
    # Write JSON data
    os.makedirs("C:/Users/Lee/toeic_quiz_app", exist_ok=True)
    json_path = "C:/Users/Lee/toeic_quiz_app/quiz_data.json"
    with open(json_path, "w", encoding="utf-8") as f:
        json.dump(all_sentences, f, indent=2, ensure_ascii=False)
        
    # Write JS data
    js_path = "C:/Users/Lee/toeic_quiz_app/quiz_data.js"
    with open(js_path, "w", encoding="utf-8") as f:
        f.write("// Auto-generated from PDF\n")
        f.write("const QUIZ_DATA = ")
        json.dump(all_sentences, f, indent=2, ensure_ascii=False)
        f.write(";\n")
        
    print(f"Successfully generated database with {len(all_sentences)} items.")
    print(f"Saved JSON to: {json_path}")
    print(f"Saved JS to: {js_path}")

if __name__ == "__main__":
    parse_pdf()
