from bs4 import BeautifulSoup

from app.pipeline.research import (
    _extract_people_from_html,
    detect_pricing_model,
    fingerprint_html_and_headers,
)


def test_fingerprint_html_and_headers():
    html = """
    <html>
      <head>
        <script src="/_next/static/chunks/main.js"></script>
        <script src="https://js.stripe.com/v3/"></script>
        <script src="https://us.i.posthog.com/static/array.js"></script>
      </head>
      <body>Built with Tailwind</body>
    </html>
    """
    headers = {"x-vercel-id": "iad1::abc", "cf-ray": "12345-DFW"}
    found = fingerprint_html_and_headers(html, headers)
    assert "Next.js" in found
    assert "Stripe" in found
    assert "PostHog" in found
    assert "Vercel" in found
    assert "Cloudflare" in found


def test_detect_pricing_model():
    assert detect_pricing_model("Start today with our Free Plan forever!") == "freemium"
    assert detect_pricing_model("Pro plan is $100 / month. No free tier.") == "paid_only"
    assert detect_pricing_model("Enterprise workflow platform. Book a demo with our team.") == "demo_only"


def test_extract_people_from_html():
    html = """
    <html>
      <head>
        <script type="application/ld+json">
          {"@type": "Organization", "founder": [{"@type": "Person", "name": "Jane Doe", "jobTitle": "CEO"}]}
        </script>
      </head>
      <body>
        <div>Leadership: Alex Rivera, Co-Founder & CTO</div>
      </body>
    </html>
    """
    soup = BeautifulSoup(html, "html.parser")
    people = _extract_people_from_html(soup, "about_page")
    names = {p["full_name"] for p in people}
    assert "Jane Doe" in names
    assert "Alex Rivera" in names
