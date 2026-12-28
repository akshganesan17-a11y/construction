"""Makes invented bank statement PDFs for the tests. Run: python3 tests/fixtures/make_pdfs.py"""
import os
from reportlab.lib.pagesizes import A4
from reportlab.lib.pdfencrypt import StandardEncryption
from reportlab.pdfgen import canvas
here = os.path.dirname(os.path.abspath(__file__))
f = lambda p: "" if p is None else f"{p/100:,.2f}"

def make(name, style, password=None, broken=False):
    c = canvas.Canvas(os.path.join(here, name), pagesize=A4, invariant=1, encrypt=StandardEncryption(password, canPrint=1) if password else None)
    bal, n = 20000000, 0
    def head():
        c.setFont("Helvetica-Bold", 12); c.drawString(40, 800, "EXAMPLE BANK LTD"); c.setFont("Helvetica", 8)
        c.drawString(40, 785, "Account No: 00000012345678   Period: 01/11/2026 to 30/11/2026")
        c.setFont("Helvetica-Bold", 7)
        if style == "wrap":
            for x, a, b in [(40, "Txn", "Date"), (400, "Withdrawal", "Amount"), (470, "Deposit", "Amount")]: c.drawString(x, 762, a); c.drawString(x, 753, b)
            c.drawString(95, 757, "Description"); c.drawString(300, 757, "Ref No"); c.drawRightString(560, 757, "Balance")
        else:
            c.drawString(40, 757, "Date"); c.drawString(95, 757, "Narration"); c.drawString(300, 757, "Chq./Ref.No."); c.drawRightString(440, 757, "Withdrawal Amt."); c.drawRightString(505, 757, "Deposit Amt."); c.drawRightString(568, 757, "Closing Balance")
        c.setFont("Helvetica", 7)
    for page in range(2):
        head(); y = 738
        for i in range(18):
            n += 1; credit = n % 7 == 0; amt = (150000 + n * 1375) * (10 if credit else 1); bal += amt if credit else -amt
            c.drawString(40, y, f"{(n-1)%28+1 if n<=28 else 28:02d}/11/2026" if style != "wrap" else f"{min(n,28):02d} Nov 2026")
            c.drawString(95, y, f"UPI-VENDOR {'ABCDEFG'[n%7]} TRADERS-vendor{n%7}@okbank"); c.drawString(95, y - 9, f"-EXMP0001234-{500000000000+n}-UPI")
            c.drawString(300, y, str(500000000000 + n))
            if credit: c.drawRightString(505, y, f(amt))
            else: c.drawRightString(440, y, f(amt))
            c.drawRightString(568, y, f(bal + (100 if broken and n == 20 else 0))); y -= 24
        c.drawString(40, 60, "This is a computer generated statement and needs no signature."); c.drawString(500, 40, f"Page {page+1} of 2"); c.showPage()
    c.save()
make("plain.pdf", "plain"); make("wrap.pdf", "wrap"); make("locked.pdf", "plain", password="ABCD1234"); make("broken.pdf", "plain", broken=True)

def email():
    c = canvas.Canvas(os.path.join(here, "email.pdf"), pagesize=A4, invariant=1); c.setFont("Helvetica", 10)
    for i, t in enumerate(["You have done a UPI txn. Check details!", "Example Alerts <alerts@example.bank.in>", "Dear Customer,", "Rs.40.00 is debited from your account ending 4321 towards VPA", "Q700000001@ybl (Corner tea house) on 10-08-26.", "UPI transaction reference no.: 700000000001.", "If you did not authorize this transaction, please report it immediately."]): c.drawString(60, 760 - i * 24, t)
    c.save()
email()
