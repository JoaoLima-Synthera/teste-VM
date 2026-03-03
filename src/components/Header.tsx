import { Activity } from "lucide-react";

export default function Header() {
    return (
        <header className="sticky top-0 z-50 w-full bg-white border-b border-border shadow-sm">
            <div className="max-w-7xl mx-auto flex h-16 items-center justify-between px-4 md:px-6 lg:px-8">
                <div className="flex items-center gap-2">
                    <div className="flex items-center justify-center w-10 h-10 rounded-xl bg-primary/10 text-primary">
                        <Activity className="h-6 w-6" />
                    </div>
                    <div className="flex flex-col">
                        <span className="text-xl font-bold tracking-tight text-slate-900 leading-none">
                            Syn Health
                        </span>
                        <span className="text-xs font-medium text-emerald-600">
                            AI Clinical Assistant
                        </span>
                    </div>
                </div>

                <div className="flex items-center gap-4">
                    <span className="text-sm font-medium text-muted-foreground hidden sm:inline-flex">
                        Dr. Médico
                    </span>
                    <div className="h-8 w-8 rounded-full bg-slate-200 border-2 border-white shadow-sm overflow-hidden">
                        {/* Avatar placeholder */}
                        <div className="w-full h-full bg-primary/20 flex items-center justify-center text-primary font-bold text-xs">
                            M
                        </div>
                    </div>
                </div>
            </div>
        </header>
    );
}
