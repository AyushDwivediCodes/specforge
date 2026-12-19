import type { Plan } from "../shared/schema";

export const DEFAULT_GEMINI_MODEL = "gemini-3-flash-preview";

export interface LlmClient {
  readonly model: string;
  readonly mode: "gemini" | "demo";
  generateJson(prompt: string): Promise<string>;
}

export class LlmRequestError extends Error {
  constructor(message: string, public readonly status?: number) {
    super(message);
    this.name = "LlmRequestError";
  }
}

export class GeminiClient implements LlmClient {
  readonly mode = "gemini" as const;

  constructor(
    private readonly apiKey: string,
    public readonly model: string = DEFAULT_GEMINI_MODEL
  ) {}

  async generateJson(prompt: string): Promise<string> {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(this.model)}:generateContent`;

    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-goog-api-key": this.apiKey,
      },
      body: JSON.stringify({
        contents: [
          {
            role: "user",
            parts: [{ text: prompt }],
          },
        ],
        generationConfig: {
          responseMimeType: "application/json",
          temperature: 0.4,
        },
      }),
    });

    if (!response.ok) {
      throw new LlmRequestError(
        `Gemini API request failed with HTTP ${response.status}.`,
        response.status
      );
    }

    const payload = (await response.json()) as {
      candidates?: Array<{
        content?: {
          parts?: Array<{ text?: string }>;
        };
      }>;
    };

    const text = payload.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text || typeof text !== "string") {
      throw new LlmRequestError("Gemini API returned an empty response.");
    }

    return text;
  }
}

export const DEMO_PLAN: Plan = {
  summary:
    "An internal inventory and dispatch operations platform for a regional distributor managing multi-warehouse stock, purchase orders, route-based dispatches, and delivery confirmations with role-based access for ops managers, warehouse staff, and drivers.",
  assumptions: [
    "Authentication uses company-managed accounts with role-based access (admin, warehouse, driver).",
    "Existing SKU catalogs can be imported via CSV during onboarding before live traffic starts.",
    "Single currency (INR) and standard GST invoicing formats are sufficient for v1.",
  ],
  clarifyingQuestions: [
    "How many warehouses and active SKUs need to be supported at launch, and what is the expected daily dispatch volume?",
    "Should stock deductions happen when a dispatch sheet is created or when goods leave the warehouse gate?",
    "Do drivers need offline capture for proof-of-delivery photos when operating in low-connectivity zones?",
    "Which ERP or accounting tool (if any) must sync stock levels and completed invoices?",
  ],
  userStories: [
    {
      id: "US-01",
      role: "warehouse manager",
      goal: "view live stock levels across warehouses with low-stock alerts",
      benefit: "reorder decisions happen before stockouts delay customer dispatches",
      priority: "Must",
      acceptanceCriteria: [
        "Filter inventory table by warehouse, SKU, and category.",
        "Highlight SKUs whose available quantity is at or below their reorder threshold.",
        "Reflect manual stock adjustments immediately with an audit log entry.",
      ],
      estimatePoints: 5,
    },
    {
      id: "US-02",
      role: "operations lead",
      goal: "create a dispatch order by selecting a retailer, line items, and assigned driver",
      benefit: "daily routes are planned without manual spreadsheet coordination",
      priority: "Must",
      acceptanceCriteria: [
        "Validate requested quantity against available stock before confirming.",
        "Reserve allocated units automatically so two orders cannot double-book stock.",
        "Transition order status through Draft, Assigned, In Transit, and Delivered.",
      ],
      estimatePoints: 8,
    },
    {
      id: "US-03",
      role: "warehouse clerk",
      goal: "record inbound purchase order receipts against a SKU batch",
      benefit: "inventory counts stay reconciled with supplier deliveries",
      priority: "Must",
      acceptanceCriteria: [
        "Capture supplier reference, received quantity, and damaged/short quantity.",
        "Increase warehouse available stock by the net accepted quantity.",
        "Store who recorded the receipt and timestamp for traceability.",
      ],
      estimatePoints: 5,
    },
    {
      id: "US-04",
      role: "driver",
      goal: "update stop status and submit delivery confirmation notes",
      benefit: "the operations team sees real-time fulfillment progress",
      priority: "Must",
      acceptanceCriteria: [
        "List only dispatches assigned to the authenticated driver for the current day.",
        "Allow marking stops as Delivered or Failed with a reason code.",
        "Release or flag failed-delivery stock for return-to-warehouse intake.",
      ],
      estimatePoints: 5,
    },
    {
      id: "US-05",
      role: "operations lead",
      goal: "export daily dispatch summaries and stock aging reports as CSV",
      benefit: "finance and management can reconcile shipments quickly",
      priority: "Should",
      acceptanceCriteria: [
        "Generate CSV filtered by date range and warehouse.",
        "Include order totals, fulfilled vs. failed counts, and driver assignments.",
      ],
      estimatePoints: 3,
    },
    {
      id: "US-06",
      role: "admin",
      goal: "configure reorder thresholds and user role assignments",
      benefit: "access stays least-privilege as staff and SKUs grow",
      priority: "Should",
      acceptanceCriteria: [
        "Assign roles (admin, warehouse, driver) and deactivate departing users.",
        "Update per-SKU reorder thresholds without code changes.",
      ],
      estimatePoints: 3,
    },
  ],
  dataModel: [
    {
      entity: "Warehouse",
      fields: [
        { name: "id", type: "uuid", notes: "Primary key" },
        { name: "name", type: "varchar(120)", notes: "Unique branch name" },
        { name: "region", type: "varchar(60)" },
      ],
    },
    {
      entity: "Sku",
      fields: [
        { name: "id", type: "uuid", notes: "Primary key" },
        { name: "code", type: "varchar(40)", notes: "Unique SKU code" },
        { name: "name", type: "varchar(160)" },
        { name: "unit", type: "varchar(20)", notes: "e.g., box, carton, kg" },
        { name: "reorderThreshold", type: "integer" },
      ],
    },
    {
      entity: "StockBalance",
      fields: [
        { name: "warehouseId", type: "uuid", notes: "FK -> Warehouse.id" },
        { name: "skuId", type: "uuid", notes: "FK -> Sku.id" },
        { name: "onHand", type: "integer", notes: "Physical units" },
        { name: "reserved", type: "integer", notes: "Committed to open dispatches" },
      ],
    },
    {
      entity: "DispatchOrder",
      fields: [
        { name: "id", type: "uuid", notes: "Primary key" },
        { name: "warehouseId", type: "uuid", notes: "FK -> Warehouse.id" },
        { name: "retailerName", type: "varchar(160)" },
        { name: "driverId", type: "uuid", notes: "Nullable FK -> User.id" },
        { name: "status", type: "enum", notes: "draft | assigned | in_transit | delivered | failed" },
        { name: "scheduledDate", type: "date" },
      ],
    },
    {
      entity: "StockLedgerEntry",
      fields: [
        { name: "id", type: "uuid", notes: "Primary key" },
        { name: "warehouseId", type: "uuid" },
        { name: "skuId", type: "uuid" },
        { name: "delta", type: "integer", notes: "Positive inbound, negative outbound" },
        { name: "reason", type: "varchar(80)", notes: "po_receipt | dispatch | adjustment | return" },
        { name: "createdBy", type: "uuid", notes: "FK -> User.id" },
        { name: "createdAt", type: "timestamp" },
      ],
    },
  ],
  apiEndpoints: [
    { method: "GET", path: "/api/inventory", description: "List stock balances filterable by warehouse, SKU, and low-stock status." },
    { method: "POST", path: "/api/inventory/adjustments", description: "Record an audited stock adjustment or inbound receipt." },
    { method: "GET", path: "/api/dispatches", description: "Query dispatch orders by date, status, warehouse, or assigned driver." },
    { method: "POST", path: "/api/dispatches", description: "Create a dispatch order and atomically reserve allocated SKU quantities." },
    { method: "PATCH", path: "/api/dispatches/:id/status", description: "Advance order status and capture delivery outcome or failure reason." },
    { method: "GET", path: "/api/reports/dispatches.csv", description: "Export filtered dispatch summaries for finance and operations." },
  ],
  milestones: [
    {
      name: "M1 — Schema, Auth & Core Inventory",
      durationDays: 7,
      deliverables: [
        "Database migrations, RBAC authentication, and CSV SKU import.",
        "Inventory dashboard with low-stock indicators and stock ledger API.",
      ],
    },
    {
      name: "M2 — Dispatch Planning & Stock Reservation",
      durationDays: 8,
      deliverables: [
        "Dispatch creation flow with atomic stock reservation checks.",
        "Driver assignment and status transition workflow.",
      ],
    },
    {
      name: "M3 — Driver Fulfillment, Reporting & Pilot",
      durationDays: 6,
      deliverables: [
        "Mobile-friendly driver view for delivery confirmations and failed-stop reasons.",
        "CSV export, audit trail verification, and pilot rollout at one warehouse.",
      ],
    },
  ],
  risks: [
    {
      risk: "Concurrent dispatch creation could oversell low-stock SKUs.",
      mitigation: "Wrap stock reservation checks in a serializable DB transaction or atomic conditional UPDATE.",
    },
    {
      risk: "Drivers lose cellular coverage during last-mile delivery updates.",
      mitigation: "Keep status payloads minimal with idempotency keys and add local retry queueing in phase 2.",
    },
    {
      risk: "Dirty initial SKU spreadsheets cause duplicate codes during onboarding.",
      mitigation: "Validate uniqueness and preview row errors in the CSV importer before committing records.",
    },
  ],
};

export class MockClient implements LlmClient {
  readonly mode = "demo" as const;
  readonly model = "demo-mock";

  async generateJson(_prompt: string): Promise<string> {
    return JSON.stringify(DEMO_PLAN);
  }
}
