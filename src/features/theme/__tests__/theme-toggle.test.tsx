import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { ThemeCycleButton, ThemeSegmentedControl } from "../components/theme-toggle";
import Home from "@/app/page";
import AuthLayout from "@/app/(auth)/layout";

it("renders a labeled group with System selected before hydration", () => {
  const html = renderToStaticMarkup(<ThemeSegmentedControl />);
  expect(html).toContain('role="group"');
  expect(html).toContain('aria-label="Theme preference"');
  const buttons = html.match(/<button\b.*?<\/button>/g) ?? [];
  expect(buttons).toHaveLength(3);
  ["Light", "Dark", "System"].forEach((label, index) => {
    const button = buttons[index];
    expect(button).toContain(label);
    expect(button).toContain('aria-pressed="' + (label === "System") + '"');
    expect(button).toContain('aria-hidden="true"');
    expect(button).toContain("focus-visible:ring-teal-700");
    expect(button).toContain("dark:focus-visible:ring-teal-400");
    expect(button).toContain("min-h-[44px]");
  });
});

it("gives the compact control a target, current preference and next action", () => {
  const html = renderToStaticMarkup(<ThemeCycleButton />);
  expect(html).toMatch(/aria-label="[^"]*System[^"]*Light[^"]*"/);
  expect(html).toContain('title="');
  expect(html).toContain("min-h-[44px]");
  expect(html).toContain("min-w-[44px]");
});

it("offers a theme switch in both public headers", () => {
  for (const shell of [<Home key="landing" />, <AuthLayout key="auth">Form</AuthLayout>]) {
    const header = renderToStaticMarkup(shell).split("</header>")[0];
    expect(header).toMatch(/aria-label="[^"]*System[^"]*Light[^"]*"/);
  }
});

it("keeps language controls available next to theme controls in both public headers", () => {
  for (const shell of [<Home key="landing" />, <AuthLayout key="auth">Form</AuthLayout>]) {
    const header = renderToStaticMarkup(shell).split("</header>")[0];
    expect(header).toContain('aria-label="العربية — Switch to Arabic"');
  }
});
