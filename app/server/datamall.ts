import "dotenv/config";

export async function fetchDatamall(url: string | URL, init?: RequestInit): Promise<Response> {
    return fetch(url, {
        ...init,
        headers: {
            AccountKey: process.env.DATAMALL_API_KEY!,
            accept: "application/json",
            ...init?.headers,
        },
    });
}

export async function fetchDatamallPaginated<T>(endpoint: string): Promise<T[]> {
    const items: T[] = [];
    for (let skip = 0; ; skip += 500) {
        const url = new URL(endpoint);
        url.searchParams.set("$skip", String(skip));
        const response = await fetchDatamall(url).catch(error => {
            console.error(`Failed to fetch DataMall ${url.pathname}`, error);
            throw error;
        });
        if (!response.ok) throw new Error(`Failed to fetch DataMall ${url.pathname}: ${response.status}`);
        const data: { value?: T[] } = await response.json();
        if (!Array.isArray(data.value)) throw new Error(`Invalid DataMall response from ${url.pathname}`);
        const { value } = data;
        if (!value.length) return items;
        items.push(...value);
    }
}
