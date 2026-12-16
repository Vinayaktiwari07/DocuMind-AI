"""Original, fictional English university documents and independent training phrases."""

from pathlib import Path
import json, itertools, random, textwrap
import cv2
import numpy as np
from PIL import Image, ImageFont, ImageDraw
from sklearn.linear_model import LogisticRegression
from sklearn.feature_extraction.text import TfidfVectorizer

ROOT = Path(__file__).resolve().parents[1]


def write(p, obj):
    p.write_text(json.dumps(obj, ensure_ascii=False, indent=2), encoding="utf8")


CORPUS = {
    "Notice": (
        "Notice to students|Department announcement|Important circular|Public notice|Official notification|Campus advisory",
        "All students are informed|This is to notify all candidates|The following schedule is announced|Attendance is mandatory|The department announces|Please take note",
        "report to the venue by the deadline|registration closes today|check the revised timetable|by order of the registrar",
    ),
    "Application": (
        "Application for permission|Request for a waiver|Application to the dean|Student petition|Leave application|Request for approval",
        "I request permission|Kindly grant me|I would like to apply for|I humbly request|Please approve my application|I am applying for",
        "I have attached the proof|please consider my request|thank you for considering my application|kindly grant approval",
    ),
    "Certificate": (
        "Certificate of completion|Participation certificate|Award of merit|Bonafide certificate|Certificate of recognition|Achievement award",
        "This certifies that|It is hereby certified|This is to certify|We proudly certify|Awarded to the student|This certificate confirms",
        "has completed the course|has participated successfully|is a registered student|is awarded for achievement",
    ),
    "Form": (
        "Registration form|Enrolment form|Student information sheet|Consent form|Booking form|Feedback questionnaire",
        "Fill in all fields|Complete all mandatory details|Select the appropriate option|Enter the required details|Please tick one option|Complete this form",
        "applicant signature|declaration and consent|address and contact details|sign and submit",
    ),
    "Letter": (
        "Letter of recommendation|Official letter|Invitation to participate|Letter of appointment|Letter of confirmation|Reference letter",
        "Dear colleague|Dear coordinator|Dear professor|Dear sir or madam|To whom it may concern|Dear recipient",
        "yours sincerely|warm regards|yours faithfully|best wishes",
    ),
}


def train():
    pairs = [
        (" ".join(t), k)
        for k, groups in CORPUS.items()
        for t in itertools.product(*(v.split("|") for v in groups))
    ]
    vec = TfidfVectorizer(token_pattern=r"(?u)\b[a-z]{2,}\b", sublinear_tf=True)
    X = vec.fit_transform([t for t, k in pairs])
    lm = LogisticRegression(C=5, max_iter=500).fit(X, [k for t, k in pairs])
    write(
        ROOT / "model/classifier.json",
        dict(
            terms=vec.get_feature_names_out().tolist(),
            idf=vec.idf_.tolist(),
            labels=lm.classes_.tolist(),
            weights=lm.coef_.round(7).tolist(),
            bias=lm.intercept_.tolist(),
            n=len(pairs),
        ),
    )
    print(len(pairs), "training phrases,", X.shape[1], "features")


# Templates below never enter model fitting. Keep OCR truth out of the classifier.
TEST = {
    "Notice": (
        "Examination timetable|Campus bus circular|Hostel advisory|Library hours|Network maintenance|Parking notification",
        "Students should check the revised schedule before visiting the office. The change takes effect this week. Late entries will close at noon.",
    ),
    "Application": (
        "Request for study leave|Travel grant request|Fee concession|Hostel transfer|Duplicate identity card|Permission for internship",
        "I am writing to request approval from the committee. I have enclosed a copy of the supporting record for your consideration.",
    ),
    "Certificate": (
        "Course completion|Award for innovation|Proof of enrolment|Certificate of merit|Participation record|Research distinction",
        "The university confirms that the named student has successfully completed the prescribed activities and met all academic requirements.",
    ),
    "Form": (
        "Library membership|Laboratory booking|Travel consent|Alumni registration|Medical information|Hostel preferences",
        "Provide all contact details in block letters. Select one option and sign the declaration after checking the information.",
    ),
    "Letter": (
        "Conference invitation|Research reference|Internship offer|Joining confirmation|Appointment letter|Project endorsement",
        "Dear faculty member, we are pleased to confirm the arrangements discussed at our last meeting. Kindly contact the office for further details. Regards, Director.",
    ),
}
DEMO = [
    (
        "Notice",
        "Semester examination schedule",
        "Academic Affairs",
        "The revised examination timetable is available on the student portal. Students must check their assigned room and report thirty minutes before the examination.",
    ),
    (
        "Application",
        "Merit scholarship application",
        "Financial Aid",
        "I request consideration for the academic merit scholarship. My supporting marksheet and proof of enrolment are attached for review.",
    ),
    (
        "Certificate",
        "Internship completion certificate",
        "Career Services",
        "This is to certify that the student has successfully completed a summer internship in computer vision and data analytics.",
    ),
    (
        "Form",
        "Library membership form",
        "Central Library",
        "Complete all fields and sign the membership declaration. The applicant agrees to return borrowed books before the due date.",
    ),
    (
        "Letter",
        "Research fellowship offer",
        "Research Office",
        "Dear candidate, we are pleased to offer a fellowship in applied machine learning. Please confirm acceptance within seven working days. Yours sincerely, Dean.",
    ),
    (
        "Notice",
        "Course registration circular",
        "Academic Affairs",
        "Students are informed that online enrolment for open electives will close on Friday. Please check your course credits before submission.",
    ),
    (
        "Certificate",
        "Robotics workshop certificate",
        "Engineering",
        "This certificate is awarded for successful participation in the robotics and automation workshop conducted by the department.",
    ),
    (
        "Application",
        "Hostel transfer request",
        "Student Housing",
        "I kindly request a change of residence to the north hostel. I have attached the relevant consent letter and supporting information.",
    ),
    (
        "Form",
        "Laboratory access form",
        "Engineering",
        "Enter all required details to register for the digital systems laboratory. Read the rules and sign the declaration before submission.",
    ),
    (
        "Notice",
        "Placement drive notice",
        "Career Services",
        "All final year students are invited to register for the campus recruitment drive. Submit a current resume and confirm your attendance by Friday.",
    ),
]
NAMES = [
    "Anaya Verma",
    "Dev Mehta",
    "Ira Sen",
    "Aman Rao",
    "Kim Patel",
    "Riya Joshi",
    "Ravi Kapoor",
    "Tara Gupta",
    "Kabir Das",
    "Meera Shah",
]


def render(out, i, kind, title, dept, body, quality=0, layout=0):
    rng = np.random.default_rng(1240 + i)
    im = Image.new("RGB", (1240, 1640), "white")
    d = ImageDraw.Draw(im)
    lines = []
    green = "#173f38"

    def line(text, x, y, size=34, bold=False, color="#1b2533"):
        font = ImageFont.truetype(
            str(ROOT / f'static/fonts/DMSans_{"700Bold" if bold else "400Regular"}.ttf'), size
        )
        d.text((x, y), text, font=font, fill=color)
        lines.append(text)

    left = [95, 125, 85][layout]
    line("Northbridge University", left, 90, 52, True, green)
    line("Office of Academic Records", left, 171, 30)
    d.rectangle((left, 255, 1145, 259), fill=green)
    line(title, left, 313, 44, True)
    fields = {"reference": f"NU-{2600+i}", "date": f"{(i*3)%27+1:02d}/11/2026", "department": dept}
    if kind != "Notice":
        fields.update(
            name=NAMES[i % 10], registration=str(12403100 + i), email=f"student{i+101}@example.org"
        )
    tags = [
        ["Reference", "Date", "Department", "Student name", "Registration no", "Email"],
        ["Ref no", "Issue date", "Department", "Name", "Student ID", "Email"],
        ["Reference", "Date", "Dept", "Applicant name", "Roll number", "Email address"],
    ][layout]
    for j, (k, v) in enumerate(fields.items()):
        line(tags[j] + ": " + v, left, 426 + j * 68, 33)
    d.line((left, 900, 1140, 900), fill="#afc2bb", width=2)
    for j, s in enumerate(textwrap.wrap(body, 55)):
        line(s, left, 965 + j * 56, 33)
    line("Office of the Registrar", left, 1365, 33, True, green)
    line("Sample record for demonstration", left, 1440, 26)
    a = np.array(im)
    angle = [0, 3.2, -4.1, 1.65][quality]
    if angle:
        a = cv2.warpAffine(
            a,
            cv2.getRotationMatrix2D((620, 820), angle, 1),
            (1240, 1640),
            borderValue=(255, 255, 255),
        )
    if quality >= 2:
        shade = np.linspace(0.49 if quality == 2 else 0.61, 1, 1240, dtype=np.float32)[
            None, :, None
        ]
        a = np.uint8(np.clip(a * shade + rng.normal(0, 5, (*a.shape[:2], 1)), 0, 255))
    if quality == 3:
        a = cv2.GaussianBlur(a, (7, 7), 1.8)
    Image.fromarray(a).save(out, quality=86)
    return dict(
        kind=kind,
        title=title,
        fields=fields,
        text="\n".join(lines),
        file=out.name,
        angle=angle,
        quality=quality,
    )


def generate():
    train()
    ex = ROOT / "examples"
    items = [
        render(ex / f"scan-{i+1:02}.jpg", i, *row, quality=[0, 2, 0, 1, 0, 0, 1, 3, 2, 0][i])
        for i, row in enumerate(DEMO)
    ]
    write(ex / "expected.json", items)
    pages = [Image.open(ex / f"scan-{i:02}.jpg") for i in (9, 10)]
    pages[0].save(ex / "two-page-scan.pdf", save_all=True, append_images=pages[1:], resolution=155)
    ev = ROOT / "evaluation" / "inputs"
    ev.mkdir(parents=True, exist_ok=True)
    tests = []
    for kind, (titles, body) in TEST.items():
        for j, title in enumerate(titles.split("|")):
            i = len(tests)
            tests.append(
                render(
                    ev / f"test-{i:02}.jpg",
                    50 + i,
                    kind,
                    title,
                    ["Design", "Physics", "Engineering", "Economics"][i % 4],
                    body,
                    i % 4,
                    j % 3,
                )
            )
    write(ev / "truth.json", tests)


if __name__ == "__main__":
    generate()
