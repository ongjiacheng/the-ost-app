import type { ComponentProps } from "react";
import { useLocation } from "react-router";
import BetaShell from "../beta/shared/AppShell";
import AppShell from "./AppShell";

export default function PageShell(props: ComponentProps<typeof AppShell>) {
    const { pathname } = useLocation();
    return /^\/beta(?:\/|$)/.test(pathname) ? <BetaShell {...props} /> : <AppShell {...props} />;
}
