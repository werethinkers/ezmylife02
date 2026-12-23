import React, { useEffect, useId, useState } from 'react';
import { ensureMermaid } from '@/lib/startupLibs';
import { prepareMermaid } from '../lib/projectionFormat';

interface MermaidDiagramProps {
    code: string | undefined;
    title: string;
}

type MermaidApi = { render: (id: string, text: string) => Promise<{ svg: string }> };

// Draws its own diagram once Mermaid has loaded. It used to leave the raw diagram text in a
// div for a page-level effect to find, and in the All-in-One view that effect ran before the
// div existed, so the code showed instead of the drawing until the tab was changed (F015).
export const MermaidDiagram: React.FC<MermaidDiagramProps> = ({ code, title }) => {
    const diagramCode = code || '';
    const hasContent = !!diagramCode && !diagramCode.includes("Information not");
    const id = `sa-mermaid-${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
    const [svg, setSvg] = useState<string | null>(null);
    const [failed, setFailed] = useState(false);

    useEffect(() => {
        if (!hasContent) return;
        let cancelled = false;
        setSvg(null);
        setFailed(false);
        ensureMermaid()
            .then(async () => {
                const mermaid = (window as unknown as { mermaid?: MermaidApi }).mermaid;
                if (!mermaid) throw new Error('Mermaid did not load');
                const { svg: drawn } = await mermaid.render(id, prepareMermaid(diagramCode));
                if (!cancelled) setSvg(drawn);
            })
            .catch(() => {
                document.getElementById(`d${id}`)?.remove(); // Mermaid leaves a scratch node behind on a parse error
                if (!cancelled) setFailed(true);
            });
        return () => { cancelled = true; };
    }, [diagramCode, hasContent, id]);

    return (
        <div className="bg-white p-6 rounded-lg shadow-sm border border-zinc-200 page-break-avoid mt-8">
            <h3 className="text-2xl font-bold text-center mb-6 text-zinc-800">{title}</h3>
            {!hasContent ? (
                <div className="text-center text-zinc-500 py-8">
                    <p>No diagram available for this section.</p>
                </div>
            ) : svg ? (
                <div
                    className="text-center p-4 border rounded-lg bg-zinc-50 shadow-inner min-h-[200px] flex items-center justify-center [&_svg]:max-w-full"
                    dangerouslySetInnerHTML={{ __html: svg }}
                />
            ) : failed ? (
                <div className="p-4 bg-red-50 border border-red-200 rounded-lg text-red-700 text-left">
                    <p className="font-bold">The diagram could not be drawn</p>
                    <details className="text-xs mt-2">
                        <summary>Show the diagram text</summary>
                        <pre className="mt-2 font-mono bg-red-100 p-2 rounded whitespace-pre-wrap">{diagramCode}</pre>
                    </details>
                </div>
            ) : (
                <div className="text-center p-4 border rounded-lg bg-zinc-50 shadow-inner min-h-[200px] flex items-center justify-center text-zinc-500">
                    Drawing the diagram…
                </div>
            )}
        </div>
    );
};
