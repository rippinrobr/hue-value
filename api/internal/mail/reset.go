package mail

import (
	"bytes"
	"fmt"
	"html/template"
	texttemplate "text/template"
	"time"
)

// PasswordReset builds the reset email for link, which works for valid.
func PasswordReset(to, link string, valid time.Duration, idempotencyKey string) Message {
	data := struct{ Link, When string }{link, duration(valid)}
	var text, html bytes.Buffer
	if err := resetText.Execute(&text, data); err != nil {
		panic(err) // the templates are fixed, so this only fails on a programming error
	}
	if err := resetHTML.Execute(&html, data); err != nil {
		panic(err)
	}
	return Message{
		To:             to,
		Subject:        "Reset your Hue & Value password",
		Text:           text.String(),
		HTML:           html.String(),
		IdempotencyKey: idempotencyKey,
	}
}

// duration says how long a link lasts, in words: "1 hour", "2 hours", "30 minutes".
func duration(d time.Duration) string {
	n, unit := int(d.Minutes()), "minute"
	if d%time.Hour == 0 {
		n, unit = int(d.Hours()), "hour"
	}
	if n != 1 {
		unit += "s"
	}
	return fmt.Sprintf("%d %s", n, unit)
}

// The text version uses text/template, since html/template would escape the link.
var resetText = texttemplate.Must(texttemplate.New("reset").Parse(`Someone asked to reset the password for your Hue & Value account.

To choose a new password, open this link. It works once, for {{.When}}:

{{.Link}}

If you didn't ask for this, you can ignore this email. Your password won't change.

Hue & Value
`))

var resetHTML = template.Must(template.New("reset").Parse(`<!doctype html>
<html lang="en">
<body style="margin:0;padding:24px;background:#f6f5f2;font-family:-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#1f1d1a;">
  <div style="max-width:480px;margin:0 auto;background:#ffffff;border-radius:12px;padding:32px;">
    <h1 style="margin:0 0 16px;font-size:20px;">Reset your password</h1>
    <p style="margin:0 0 16px;line-height:1.5;">Someone asked to reset the password for your Hue &amp; Value account.</p>
    <p style="margin:0 0 24px;line-height:1.5;">To choose a new password, use the button below. The link works once, for {{.When}}.</p>
    <p style="margin:0 0 24px;"><a href="{{.Link}}" style="display:inline-block;background:#1f1d1a;color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:8px;font-weight:600;">Choose a new password</a></p>
    <p style="margin:0 0 8px;line-height:1.5;font-size:14px;color:#5c5750;">If the button doesn't work, copy this link into your browser:</p>
    <p style="margin:0 0 24px;font-size:14px;word-break:break-all;"><a href="{{.Link}}" style="color:#1f1d1a;">{{.Link}}</a></p>
    <p style="margin:0;line-height:1.5;font-size:14px;color:#5c5750;">If you didn't ask for this, you can ignore this email. Your password won't change.</p>
  </div>
</body>
</html>
`))
