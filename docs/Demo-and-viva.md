# DocuMind AI · Live demonstration and viva

## Three-minute walkthrough

**0:00–0:25 · Problem.** “A clerk has a folder of scans with unhelpful filenames. A student asks for a scholarship application by registration number. We want to find it quickly, with a human check before anyone relies on the extracted details.”

**0:25–1:05 · Live OCR.** Open Upload document, then Try sample image. This uses the same OCR worker as a new file. Show the resulting laboratory form and the detected tilt. Point to the registration number 12403108. Show the Model tab. Explain that the displayed score concerns document type, while OCR confidence concerns text recognition.

**1:05–1:45 · Review.** Open Extracted text. Compare the email with the scan. The expected fictional address is student109@example.org. A letter l may have replaced the digit 1. Correct the text if needed, choose Re-extract fields, confirm and check the fields. If your run already reads it correctly, open the stored Merit scholarship application sample to demonstrate the highlighted misread. Its correct address is student102@example.org.

**1:45–2:15 · Save and retrieve.** Save for review, open the queue and reopen the form. Verify after checking it. Search by 12403108. Download a searchable PDF and show the scan followed by the transcript. In the sample archive try “bursary” and show the scholarship application.

**2:15–3:00 · Evidence.** Open Analytics. Explain why 0.32% character error can coexist with only 87.04% field recall. A single wrong character breaks an exact ID match. State that the benchmark is synthetic. Discuss the five letters classified as Other. Point out the local Reader role and explain why real records need institutional approval.

## Questions you should be able to answer

1. **What is your original technical contribution?** The page preprocessing, model training and export pipeline, field mapping, ranked retrieval, correction interface and reproducible experiment. Tesseract supplies a pretrained recognizer.
2. **How do you estimate tilt?** Sample dark edges on a smaller page, project them onto horizontal rows for candidate angles and score the concentration of those rows. Rotate the original only if the score improves enough.
3. **How do you handle shadows?** Estimate local background intensity in 32-pixel tiles and scale pixel intensity relative to that estimate. Dark borders and full-bleed graphics can create artefacts.
4. **Why use TF-IDF?** It downweights words used in many training phrases and retains document-specific terms. It is small enough to run in a browser.
5. **How is a type selected?** Logistic regression computes one linear score per class. Softmax converts scores to relative probabilities. A top value below 0.37 routes the result to Other. This threshold is a design choice, not a calibrated guarantee.
6. **Are the terms in the Model tab explanations?** They are the strongest positive feature contributions for the highest-scoring class, not a proof of correctness.
7. **Why BM25?** It rewards relevant terms, reduces the effect of repeated words and adjusts for document length. Title and metadata occurrences get additional weight.
8. **Is it a chatbot or embedding search?** No. A small synonym dictionary expands queries such as bursary to scholarship. Novel paraphrases may fail.
9. **What is the difference between precision and recall?** Of 158 nonempty field predictions, 141 were exact. Of 162 expected fields, 141 were recovered. The denominators are different.
10. **How did you prevent test leakage?** Source phrases for fitting and evaluation body templates are separate. Repeated layouts and topics still make the synthetic test easier than an independent campus pilot.
11. **Why is human review needed?** A high average confidence can mask an incorrect digit. Reviewers can change the transcript and regenerate metadata without overwriting the scan.
12. **Can a reader see a pending record?** The local API filters it from the list and blocks the detail request. The packaged demo examples are fictional and publicly bundled with the application.
13. **What happens during concurrent edits?** The API compares the submitted version with the stored one. A stale save returns HTTP 409 and the user must reopen the record.
14. **What is a known weakness?** Five of six synthetic letters fell below the classifier threshold. Add independently labelled real letters, tune using validation data and evaluate on unseen institutions.
15. **How would you scale this?** Keep scans in object storage, move search to a server index scoped by user rights, paginate metadata, queue large OCR jobs and test latency on an approved corpus.

## Contribution record

Use the project brief’s participation rules. Each teammate should understand and test their contribution, record the changes they actually made and explain them during evaluation. Do not claim a university pilot or an accuracy result you have not verified.
