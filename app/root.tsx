import Button from "@mui/material/Button";
import InitColorSchemeScript from "@mui/material/InitColorSchemeScript";
import Typography from "@mui/material/Typography";
import { isRouteErrorResponse, Link, Links, Meta, Outlet, Scripts, ScrollRestoration, useRouteError } from "react-router";
import AppShell from "./components/shared/AppShell";
import { usePageViews } from "./hooks/useUI";
import "@fontsource/inter/300.css";
import "@fontsource/inter/400.css";
import "@fontsource/inter/500.css";
import "@fontsource/inter/700.css";
import "maplibre-gl/dist/maplibre-gl.css";

export function links() {
    return [{ rel: "icon", href: "/favicon.png", type: "image/png" }];
}

export function meta() {
    return [{ title: "One Stop Transport" }];
}

export function Layout({ children }: { children: React.ReactNode }) {
    return (
        <html lang="en" suppressHydrationWarning>
            <head>
                <meta charSet="UTF-8" />
                <meta name="viewport" content="width=device-width, initial-scale=1.0" />
                <script async crossOrigin="anonymous"
                    src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-6041828430467042"></script>
                <Meta />
                <Links />
            </head>
            <body><InitColorSchemeScript defaultMode="system" />{children}<ScrollRestoration /><Scripts /></body>
        </html>
    );
}

export default function Root() {
    usePageViews();
    return <AppShell><Outlet /></AppShell>;
}

export function ErrorBoundary() {
    const error = useRouteError();
    const missing = isRouteErrorResponse(error) && error.status === 404;

    return (
        <AppShell fullHeight={false}>
            <Typography component="h1" variant="h3">
                {missing ? "Page Not Found" : "Something Went Wrong"}
            </Typography>
            <Typography sx={{ mb: 3 }}>{missing ? "We couldn't find this page." : "We couldn't load this page. Please try again."}</Typography>
            <Button component={Link} to="/" variant="contained">Go to home</Button>
        </AppShell>
    );
}
