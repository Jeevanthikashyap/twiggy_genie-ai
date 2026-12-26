import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Twiggy Genie — AI Food Ordering & MCP Platform",
  description: "Order food safely from any AI assistant over MCP or Twiggy Genie.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased min-h-screen bg-food-pattern text-[#231F1D] selection:bg-[#FFF1EB] selection:text-[#EE7248]">
        {children}
      </body>
    </html>
  );
}
