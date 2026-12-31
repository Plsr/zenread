// The mail with the sign-in code. Mail programs know little CSS: the layout is
// a table, styles are inline, and only the dark theme is in a <style> element,
// which some of them ignore. Nothing is loaded from the web, so fonts are the
// reader's own. The colours are those of globals.css.
const SERIF = "Georgia, 'Times New Roman', serif";
// Georgia's figures differ in height, so the code is not set in it.
const SANS = "Inter, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

export const signInEmail = (otp: string) => {
  const intro = `Your sign-in code is ${otp}. It expires in 5 minutes.`;
  const ignore = "If you didn’t ask for this code, you can ignore this email.";

  return {
    subject: "Your zenread sign-in code",
    text: `${intro}\n\n${ignore}\n`,
    // The hidden text is the preview in the inbox and in notifications.
    html: `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<title>Your zenread sign-in code</title>
<style>
:root { color-scheme: light dark; }
@media (prefers-color-scheme: dark) {
  .desk { background-color: #131210 !important; }
  .sheet { background-color: #23211f !important; border-color: #413e39 !important; }
  .rule { border-color: #413e39 !important; }
  .ink { color: #e8e5de !important; }
  .muted { color: #b2ada3 !important; }
}
@media (max-width: 480px) {
  .pad { padding-left: 28px !important; padding-right: 28px !important; }
}
</style>
</head>
<body class="desk" style="margin: 0; padding: 0; background-color: #e4dfd8;">
<div style="display: none; max-height: 0; overflow: hidden;">${intro}</div>
<table role="presentation" class="desk" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#e4dfd8" style="background-color: #e4dfd8;">
<tr>
<td align="center" style="padding: 40px 12px;">
<table role="presentation" class="sheet" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#f9f7f1" style="max-width: 480px; background-color: #f9f7f1; border: 1px solid #d8d3ca; border-radius: 3px; border-collapse: separate;">
<tr>
<td class="pad ink" align="left" style="padding: 36px 44px 0; font-family: ${SERIF}; font-size: 18px; line-height: 28px; color: #25211d;">zenread</td>
</tr>
<tr>
<td class="pad" align="left" style="padding: 44px 44px 36px;">
<h1 class="ink" style="margin: 0; font-family: ${SERIF}; font-size: 30px; line-height: 36px; font-weight: normal; letter-spacing: -0.3px; color: #25211d;">Your sign-in code</h1>
<p class="ink" style="margin: 20px 0 0; font-family: ${SANS}; font-size: 40px; line-height: 48px; font-weight: 600; letter-spacing: 6px; color: #25211d;">${otp}</p>
<p class="muted" style="margin: 20px 0 0; font-family: ${SERIF}; font-size: 17px; line-height: 27px; color: #615a51;">Enter it on the page where you asked for it. It expires in 5&nbsp;minutes.</p>
</td>
</tr>
<tr>
<td class="pad rule muted" align="left" style="padding: 20px 44px 24px; border-top: 1px solid #d8d3ca; font-family: ${SERIF}; font-size: 14px; line-height: 22px; color: #615a51;">${ignore}</td>
</tr>
</table>
</td>
</tr>
</table>
</body>
</html>
`,
  };
};
