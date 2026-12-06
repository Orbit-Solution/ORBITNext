# OrbitNext — Free OCR Provider Research

This document evaluates free OCR options (both **100% free open-source self-hosted** engines and **free-tier cloud APIs**) for extracting structured fields (Supplier, Invoice Number, Date, Line Items, Taxes, Totals) from invoices and receipts into ERPNext.

---

## 1. Category A: 100% Free Open-Source (Self-Hosted inside Docker)

Unlimited pages, zero external API cost, and complete data privacy (documents never leave your server).

| Provider | What It Is | Advantages | Disadvantages | Best For |
| :--- | :--- | :--- | :--- | :--- |
| **PaddleOCR (PP-Structure)** | Baidu's deep-learning OCR + table/layout engine | Best open-source accuracy for **multi-row invoice tables** & line items; supports 80+ languages; completely free & private. | Heavy dependencies (`paddlepaddle`); slow on small CPU-only VMs; needs ~2–4 GB RAM (GPU strongly recommended for high volume). | High-volume self-hosted invoice parsing on larger/GPU servers. |
| **RapidOCR** | Lightweight ONNX Runtime port of PaddleOCR models | **Very fast on CPU-only servers** (like AWS Lightsail); tiny memory footprint compared to full PaddleOCR; much more accurate than Tesseract; 100% free & offline. | Returns raw text + bounding boxes only—no built-in table/key-value understanding, so you still need parsing rules or an LLM to map fields to ERPNext. | **Best free offline CPU fallback** on Lightsail. |
| **IBM Docling** | Modern document-to-Markdown/JSON parser | Understands full document layout, reading order, headers, and tables; outputs clean Markdown/JSON ideal for feeding into an LLM; Apache 2.0 license. | Heavier framework (downloads layout + table models ~1–2 GB); slower on small CPUs than RapidOCR. | PDF-heavy workflows feeding structured Markdown into an LLM. |
| **Surya OCR** | Modern transformer-based multilingual OCR | Excellent accuracy on messy scans, skewed photos, and 90+ languages (including non-Latin scripts like Sinhala/Tamil/Arabic). | Very **GPU-hungry** and slow on CPU; restrictive commercial license (GPL/custom license above revenue thresholds—review before commercial SaaS use). | Non-Latin/multilingual scans on GPU servers. |
| **EasyOCR** | PyTorch-based open-source OCR | Simple Python API; 80+ languages; decent on photographed receipts. | Requires PyTorch (~2 GB+ Docker image bloat); slower and less accurate on tables than PaddleOCR/RapidOCR. | Quick prototypes, not ideal for lean Lightsail containers. |
| **Tesseract OCR** | Classic Google-backed open-source engine | Tiny footprint (`apt-get install tesseract-ocr`); runs on any cheap CPU; Apache 2.0 licensed. | **Poor on invoices & receipts:** scrambles multi-column tables, struggles with shadows/skewed phone photos, and needs heavy OpenCV + regex hacks. | Clean, single-column digital text only—**avoid as primary invoice OCR**. |

---

## 2. Category B: Free-Tier Cloud OCR APIs

Zero GPU/RAM overhead on your server and highest out-of-the-box accuracy, subject to monthly/rate quotas.

| Provider | Free Tier Allowance | Advantages | Disadvantages | Best For |
| :--- | :--- | :--- | :--- | :--- |
| **Google Gemini Flash API (AI Studio)** | Free tier (rate-limited RPM/RPD per project) | **Highest structured invoice accuracy:** reads messy receipts, tables, handwriting, and directly outputs **strict JSON** matching ERPNext `Purchase Invoice` fields in a single call; zero GPU needed on Lightsail. | Strict daily/minute rate limits on free tier; documents sent to Google's cloud (check free-tier privacy terms for confidential client data; paid tier is inexpensive and private). | **Best all-around MVP & complex unstructured invoices/receipts.** |
| **Azure Document Intelligence (F0 Free)** | **500 pages / month** forever | Has a **prebuilt Invoice & Receipt AI model** that directly returns vendor name, invoice ID, dates, tax, and line items with per-field confidence scores—**no LLM required**. | **Hard cap of 2 pages per PDF** on F0 (pages 3+ are ignored); 1 req/sec limit; 4 MB max file size. | Small businesses (<500 pages/mo) wanting a dedicated prebuilt invoice extractor. |
| **Google Cloud Vision API** | **1,000 pages / month** Always Free | Very fast, reliable, handles 20 MB images & multi-language printed/handwritten text accurately. | Returns raw text + bounding boxes only (not structured invoice JSON), so you still need an LLM or complex regex rules; requires a billing account attached. | Reliable raw text extraction up to 1,000 pages/mo. |
| **OCR.space API** | **25,000 requests / month** (500/day per IP) | Huge free quota; no credit card required to start; supports simple table mode. | **1 MB max file size** and **3-page PDF limit** on free tier; lower accuracy on complex multi-vendor invoices than Gemini/Azure. | High-volume lightweight text extraction on small compressed images. |
| **AWS Textract** | **1,000 pages / month** (first 3 months only) | Purpose-built `AnalyzeExpense` API for invoices/receipts; stays inside your AWS ecosystem. | **Not permanently free**—expires after 3 months (then ~$10–$15 per 1,000 pages). | Teams already committed to AWS budget after the 3-month trial. |

---

## 3. Do You Need an LLM If You Use Google Cloud Vision OCR?

**Yes — for multi-vendor invoices and receipts.**

- Google Cloud Vision (`DOCUMENT_TEXT_DETECTION`) returns **raw text and X/Y coordinates** only. It does **not** know which number is the Subtotal vs. Tax vs. Grand Total, or how to group rows into ERPNext line items.
- Your 3 options:
  1. **Google Cloud Vision + Regex/Coordinate Rules (No LLM):** Only practical if you scan 1–2 fixed, identical vendor templates.
  2. **Google Cloud Vision + Text LLM (2 API calls):** Vision extracts raw text → a text LLM parses it into ERPNext JSON. Works, but adds extra latency and failure points.
  3. **Skip Google Cloud Vision (Recommended — 1 API call):** Either send the PDF/image directly to **Gemini Flash Vision** (extracts and structures ERPNext JSON in one call) **or** use a prebuilt invoice AI model like **Azure Document Intelligence F0** (returns structured invoice fields directly without an LLM).

---

## 4. Recommended OrbitNext OCR Strategy (Deferred to Phase 4)

When Phase 4 is approved, implement a pluggable `BaseOCRProvider` interface inside `src/orbitnext/ocr/providers/` so the active engine can be switched from **OCR Settings** in ERPNext without code changes:

1. **Primary Provider (Structured Accuracy):** **Gemini Flash Vision** *or* **Azure Document Intelligence F0** (zero server RAM/GPU load, high accuracy on messy multi-vendor invoices).
2. **Fallback Provider (100% Free, Unlimited & Private):** **RapidOCR** running locally on CPU inside a dedicated, horizontally scalable `queue-ocr` worker container.
