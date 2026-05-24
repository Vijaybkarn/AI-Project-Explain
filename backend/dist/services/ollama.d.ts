export interface OllamaModel {
    name: string;
    model: string;
    modified_at: string;
    size: number;
    digest: string;
    details?: {
        format?: string;
        family?: string;
        families?: string[];
        parameter_size?: string;
        quantization_level?: string;
    };
}
export interface OllamaGenerateRequest {
    model: string;
    prompt: string;
    stream?: boolean;
    options?: {
        temperature?: number;
        top_p?: number;
        top_k?: number;
        num_predict?: number;
    };
}
export interface OllamaGenerateResponse {
    model: string;
    created_at: string;
    response: string;
    done: boolean;
    context?: number[];
    total_duration?: number;
    load_duration?: number;
    prompt_eval_count?: number;
    prompt_eval_duration?: number;
    eval_count?: number;
    eval_duration?: number;
}
export declare class OllamaService {
    private baseUrl;
    private modelsCache;
    private cacheTTL;
    constructor(baseUrl?: string);
    fetchModels(endpointUrl?: string): Promise<OllamaModel[]>;
    generate(request: OllamaGenerateRequest, endpointUrl?: string): Promise<OllamaGenerateResponse>;
    generateStream(request: OllamaGenerateRequest, endpointUrl?: string): AsyncGenerator<OllamaGenerateResponse, void, unknown>;
    healthCheck(endpointUrl?: string): Promise<boolean>;
    clearCache(endpointUrl?: string): void;
}
export declare const ollamaService: OllamaService;
