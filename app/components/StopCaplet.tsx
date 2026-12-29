import Caplet from "./Caplet";

export default function StopCaplet({ code, large, to }: { code: string; large?: boolean; to?: string }) {
    return (
        <Caplet
            label={code}
            large={large}
            to={to}
            borderRadius={1}
            bgcolor="#A1D242"
            color="#222"
        />
    );
}
