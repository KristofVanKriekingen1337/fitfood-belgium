import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import "@/shared/i18n";
import { setLanguage } from "@/shared/i18n";
import { AuthPage } from "./auth-page";

const login = vi.hoisted(() => vi.fn());
vi.mock("@/shared/backend", () => ({
  backend: () => ({ auth: { signInWithPassword: login } }),
  supabase: {},
  result: async (request: Promise<{ error?: Error }>) => {
    const response = await request;
    if (response.error) throw response.error;
  },
}));

beforeEach(() => {
  setLanguage("en");
  login.mockReset();
});

describe("sign in", () => {
  it("labels inputs and shows validation without sending missing fields", async () => {
    const user = userEvent.setup();
    render(<AuthPage mode="login" />, { wrapper: MemoryRouter });
    await user.click(screen.getByRole("button", { name: "Sign in" }));
    expect(
      await screen.findByText("Enter a valid email address."),
    ).toBeVisible();
    expect(screen.getByLabelText("Email address")).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    expect(login).not.toHaveBeenCalled();
  });

  it("submits valid credentials and localizes the failure and interface", async () => {
    const user = userEvent.setup();
    login.mockResolvedValue({
      error: new Error("Untranslated service response"),
    });
    render(<AuthPage mode="login" />, { wrapper: MemoryRouter });
    await user.selectOptions(
      screen.getByRole("combobox", { name: "Language" }),
      "nl",
    );
    expect(
      screen.getByRole("heading", { name: "Welkom terug." }),
    ).toBeVisible();
    await user.type(
      screen.getByLabelText("E-mailadres"),
      "athlete@example.test",
    );
    await user.type(screen.getByLabelText("Wachtwoord"), "test password");
    await user.click(screen.getByRole("button", { name: "Aanmelden" }));
    expect(login).toHaveBeenCalledWith({
      email: "athlete@example.test",
      password: "test password",
    });
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Controleer je e-mailadres",
    );
  });
});
