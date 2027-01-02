import type { ComponentProps } from "react";
import { Link } from "react-router";
import { buildPageHref } from "../../../lib/beta/page";

export function PageLink({ to, ...props }: ComponentProps<typeof Link>) {
    return <Link {...props} to={buildPageHref(to)} />;
}
