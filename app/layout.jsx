
import "./globals.css";

export const metadata = {
  title: "AI Studio Private",
  description: "Il tuo AI Website Builder privato"
};

export default function RootLayout({ children }) {
  return (
    <html lang="it">
      <body style={{ margin: 0 }}>{children}</body>
    </html>
  );
}
