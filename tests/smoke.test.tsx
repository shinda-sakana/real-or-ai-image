import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import Home from "@/app/page";

test("renders the challenge entry point", () => {
  render(<Home />);
  expect(screen.getByRole("heading", { name: "真假鉴定局" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "领取题目" })).toBeInTheDocument();
});
