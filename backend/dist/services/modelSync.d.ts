export interface OllamaEndpointRow {
    id: string;
    name: string;
    base_url: string;
    is_local?: boolean;
    is_enabled?: boolean;
}
export declare function ensureLocalEndpoint(): Promise<OllamaEndpointRow | null>;
export declare function syncEndpointModels(endpoint: OllamaEndpointRow, options?: {
    force?: boolean;
}): Promise<number>;
export declare function syncLocalEndpoints(options?: {
    force?: boolean;
}): Promise<void>;
