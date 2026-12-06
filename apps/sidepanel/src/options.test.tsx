import { describe, it, expect, vi } from "vitest";
import { act } from "react";
import { createFakeChrome, settle } from "./tests/fake-chrome";

const signOut = vi.hoisted(() =>
  vi.fn((afterSignOut: () => void) => {
    afterSignOut();
    return Promise.resolve();
  }),
);

vi.mock("@clerk/chrome-extension", () => ({
  ClerkProvider: ({ children }: { children: unknown }) => children,
  useUser: () => ({
    isLoaded: true,
    isSignedIn: true,
    user: {
      firstName: "Ada",
      lastName: "Lovelace",
      imageUrl: "",
      emailAddresses: [{ emailAddress: "ada@example.com" }],
    },
  }),
  useAuth: () => ({ signOut }),
}));
vi.mock("@/lib/config", () => ({
  config: {
    apiUrl: "http://localhost:3000",
    clerkPublishableKey: "pk_test_fake",
    clerkSyncHost: "http://localhost:3000",
  },
}));

const fake = createFakeChrome();
vi.stubGlobal("chrome", fake.chrome);
Reflect.set(globalThis, "IS_REACT_ACT_ENVIRONMENT", true);

describe("options page", () => {
  it("sends SIGN_OUT to the extension after Clerk signs out", async () => {
    const panel = fake.listen({ as: "panel" });
    const background = fake.listen({ as: "background" });
    document.body.innerHTML = '<div id="root"></div>';
    await act(async () => {
      await fake.load({ as: "options", fn: () => import("./options") });
    });

    const signOutButton = [...document.querySelectorAll("button")].find(
      (button) => button.textContent === "Sign Out",
    );
    await act(async () => {
      fake.run({ as: "options", fn: () => signOutButton?.click() });
      await settle();
    });

    expect(signOut).toHaveBeenCalledTimes(1);
    expect(panel).toEqual([{ type: "SIGN_OUT" }]);
    expect(background).toEqual([{ type: "SIGN_OUT" }]);
  });
});
