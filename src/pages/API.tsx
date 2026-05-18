import { useEffect, useState } from "react";
import { useStore } from "../lib/store";
import { analyzeBrainStatus, exportBrainStatusForMake } from "../lib/brainEngine";

/**
 * Endpoint /api para que Make.com pueda leer el estado del cerebro
 * 
 * Uso:
 * GET /api?action=status → Devuelve JSON con análisis de ventas vs meta
 * GET /api?action=health → Devuelve estado del sistema
 */
export default function API() {
  const { sales, goals } = useStore();
  const [response, setResponse] = useState<Record<string, unknown>>({});

  useEffect(() => {
    // Leer parámetro 'action' de la URL
    const params = new URLSearchParams(window.location.search);
    const action = params.get("action") || "status";

    if (action === "status") {
      // Análisis completo del cerebro
      const brainStatus = analyzeBrainStatus(sales, goals, {
        monthlyGoalAmount: 2_000_000, // Tu meta actual
      });
      const payload = exportBrainStatusForMake(brainStatus);
      setResponse(payload);
    } else if (action === "health") {
      // Estado del sistema
      setResponse({
        status: "ok",
        timestamp: new Date().toISOString(),
        total_sales: sales.length,
        total_goals: goals.length,
        version: "1.0.0",
      });
    } else {
      setResponse({
        error: "Acción no válida. Usa ?action=status o ?action=health",
      });
    }
  }, [sales, goals]);

  return (
    <div className="min-h-screen bg-background p-8">
      <div className="max-w-4xl mx-auto">
        <div className="bg-card border border-border rounded-lg p-6">
          <h1 className="text-2xl font-bold mb-4 text-foreground">
            Makako OS — API Endpoint
          </h1>
          <p className="text-muted-foreground mb-6">
            Este endpoint expone datos en JSON para integración con Make.com
          </p>

          <div className="bg-background border border-border rounded p-4 mb-6">
            <h2 className="font-semibold mb-2 text-foreground">Endpoints disponibles:</h2>
            <ul className="space-y-1 text-sm text-muted-foreground font-mono">
              <li>GET /api?action=status → Análisis del cerebro</li>
              <li>GET /api?action=health → Estado del sistema</li>
            </ul>
          </div>

          <div className="bg-slate-950 rounded-lg p-4 overflow-auto">
            <pre className="text-xs text-green-400">
              {JSON.stringify(response, null, 2)}
            </pre>
          </div>

          <div className="mt-6 p-4 bg-blue-500/10 border border-blue-500/20 rounded">
            <h3 className="font-semibold text-blue-400 mb-2">📡 Para Make.com</h3>
            <p className="text-sm text-muted-foreground">
              Usa este endpoint en un módulo HTTP → Make a Request:
            </p>
            <code className="block mt-2 p-2 bg-background rounded text-xs">
              {window.location.origin}/api?action=status
            </code>
          </div>
        </div>
      </div>
    </div>
  );
}
