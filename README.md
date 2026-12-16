# DocuMind AI
### Smart OCR-Based Document Digitization and Search System

**CSEAIML2026-P7 · INT422 · Final-year engineering project**

DocuMind reads scanned university documents, flags uncertain words and lets a reviewer correct, verify, search and export them. It uses an English Tesseract model in the browser and a document type classifier trained with scikit-learn. The included examples use a fictional university and invented student records. No paid API or user-supplied training data is needed.

## Try it without signing in

**[Open the public demo](https://documind-ocr-demo.sunlitcricket1.chatgpt.site)** and choose **Upload document → Try sample image**. For a portable copy, open **DocuMind-Offline.html** in a current Chrome or Edge browser. It includes the OCR engine, model, fonts and samples. Use the Windows setup if the browser restricts file storage.

Records saved in either demo stay in the current browser profile. Use fictional records and export anything you need before clearing browser data. Neither demo connects to the private hosted archive or to the local Windows database. See **START-HERE.txt** for the Hindi walkthrough, **docs/DocuMind-Report.pdf** for the experiment and **docs/Demo-and-viva.md** for the presentation.

## Windows 11 quick start

1. Download the ZIP. Right-click it and choose **Extract All**. Open the extracted **DocuMindAI** folder.
2. Double-click **Install-on-D.cmd**. It copies the project into **D:\DocuMindAI** and launches it. If that directory already exists the installer leaves it untouched. If you extracted directly there, just start **Start.cmd**.
3. On the first run, allow a Python 3.12 installation if prompted. Internet is needed for the initial Python packages. The prebuilt React interface, OCR engine and English weights are already in the project.
4. The browser opens automatically. Keep the terminal open. Create an administrator with a username and a new password of at least 10 characters. Leave the optional setup key empty for a normal local install. There are no default credentials.
5. Choose **Upload document**, then **Try sample image** or **Try 2-page PDF**. Review the fields and text. Click **Verify & save** when ready. Search for **12403108**.
6. Stop the server with Ctrl+C. On later runs, double-click **D:\DocuMindAI\Start.cmd**. Open that folder in VS Code to study or change the project.

The normal address is http://127.0.0.1:8787/. If the port is occupied, the launcher prints the alternative address. The local database is **D:\DocuMindAI\data\archive.sqlite3**. Stop the server before making a backup of the entire data folder. Keep backup copies private. If D: does not exist, run **Start.cmd** in the extracted directory.

## First GitHub push

1. Run **Start.cmd** once. In the installed folder, double-click **Push-to-GitHub.cmd**. Install Git and GitHub CLI when prompted. If Windows cannot find them after installation, reopen the script.
2. Use the GitHub browser sign-in. Never paste a password or access token into source code or a chat. Confirm that the displayed username is yours.
3. Accept the proposed new private repository **DocuMind-AI**, or enter another unused name. Type **YES** only if the displayed account and name are correct.
4. The helper verifies the original release files against **release.json**, stages only those files, makes an initial commit, creates the private repository and pushes main. It compares the remote branch with the local commit and prints the verified URL. Local logins, uploaded records, setup files and the database stay off GitHub.

Use the helper **before editing the shipped source**. It stops on modified files, an existing repository or a name collision. It does not force-push. If a previous run reached git init, inspect the state in PowerShell before continuing.

~~~powershell
Set-Location D:\DocuMindAI
git status
git remote -v
gh auth status
~~~

If a commit already exists, the private repository has already been created and origin points to your intended repository, use **git push -u origin main**. If there is no remote and no repository on GitHub yet, use **gh repo create DocuMind-AI --private --source . --remote origin --push**. When a repository exists without a local remote, connect the correct private repository first. For later edits, stage only your intended files with **git add**, inspect **git diff --cached**, commit, then push. Avoid adding your own records to tracked sample folders.

## Portable developer setup

With Python 3.12 available, from the project directory on Linux or macOS run the following.

~~~bash
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/python launch.py
~~~

For Windows, use **py -3.12 -m venv .venv** and replace **.venv/bin/python** with **.venv\Scripts\python.exe** in commands. The local service uses loopback. The normal setup does not need npm, external Tesseract, Docker or a GPU.

For Docker, run **docker compose up --build** and open http://127.0.0.1:8787/. The compose file creates a separate named data volume and binds to the local machine. Before wider deployment, configure a setup key through DOCUMIND_SETUP_KEY, HTTPS, managed user access, backups and institutional retention controls. Never expose a first-run setup page on a public network.

## Source map

| Location | Purpose |
| --- | --- |
| app/main.py | FastAPI sessions, role checks, versioned writes, audit log and SQLite |
| web/src/engine.mjs | Image normalization, deskewing, Tesseract output parsing, metadata, classifier and ranking |
| web/src/files.mjs | Image and PDF import, English OCR worker, PDF, TXT and CSV export |
| web/src/main.jsx and style.css | React screens, low-confidence overlays and corrections |
| tools/corpus.py | Fictional form generator, OpenCV degradation and scikit-learn training |
| model/classifier.json | IDF values, coefficients, vocabulary and intercepts |
| web/benchmark.mjs | OCR comparison, extraction, classification and search evaluation |
| evaluation | Ground truth, 30 rendered scans, results and individual predictions |
| static | Compiled interface, local fonts, OCR assets, synthetic demo records |
| cloud | Serverless Worker and D1 migration for the hosted edition |
| tests and web/test.mjs | API, role, search, extraction and hosted adapter tests |
| docs | Report, demonstration notes and viva questions |

## Reproduce the results

Use Python 3.12 and Node.js 24 with npm. These commands use the same working directory as the first developer example.

~~~bash
.venv/bin/python -m pip install -r requirements-dev.txt
.venv/bin/python -m unittest discover -s tests -v
.venv/bin/python tools/corpus.py
cd web
npm ci
node benchmark.mjs
node --test test.mjs
npm run build
~~~

The corpus command regenerates the training phrases, scans and classifier. The benchmark writes measured results, the sample JSON and cleaned images. Rebuild after editing client code or retraining. Small timing and rasterization differences across machines are expected. To run only the six JavaScript tests on Node.js 24, run **cd web** followed by **node --test test.mjs**.

## Evaluation boundaries

The controlled test set has 30 synthetic English pages, three label layouts, five document types and four image conditions. The raw and cleaned pipelines share the same OCR engine. Character and word error use normalized edit distance. Exact field recall is 141/162. The classifier correctly typed 25/30 pages. Five letters were routed to Other. Sixteen designed queries on eight samples measure top-1 retrieval. See the report for details. These measurements do not establish performance on real archives.

Use clear, single-column, printed English. This build does not support handwriting, Hindi OCR, arbitrary table reconstruction, encrypted PDFs, or pages rotated by 90 degrees. The file limit is 16 MB and eight pages. The stored JSON record must also fit 16 MB after conversion. PDF exports pair each cleaned scan with visible searchable transcript pages. TXT preserves Unicode, while the transcript PDF uses a Latin font. Keep original documents separately. Saved images are derivatives. The app does not keep an original binary upload or provide a legal preservation system.

## Deployment and privacy

To rebuild the public and standalone editions after the web build, run **node demo-build.mjs** from **web**. It writes **demo-build/** and **DocuMind-Offline.html** at the project root. Serve only **demo-build/** at the site root on an HTTPS static host. The browser adapter is in **web/src/browser-store.mjs**. Only the fictional examples are included.

The separate private hosted edition uses its host's private sign-in, per-owner SQL metadata in D1 and page records in R2. The Windows version uses FastAPI, SQLite, Admin, Editor and Reader accounts. They share the inference and search code. They do not sync. The cloud Worker requires a trusted host-provided identity and DB, BUCKET and static asset bindings. Its schema lives in cloud/drizzle. Use the Docker configuration for an independent Python deployment.

Search ranks the records currently visible to the user in the browser. Very large archives need server-side indexing, pagination and separate object storage. Treat the system as an academic prototype until a campus pilot validates privacy, reliability, backup and access requirements. Use only approved scans.

## Software and data credits

The English OCR model comes from Tesseract tessdata_fast. The OCR weights were supplied pre-trained. The document classifier was fitted for this project. All university examples and labelled phrases are synthetic. See static/ocr/NOTICE.txt, static/ocr/LICENSE.txt, static/licenses.txt and static/fonts/OFL.txt for third-party acknowledgements. The report gives method references. No official university records are distributed.
