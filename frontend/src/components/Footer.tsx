import { Link } from 'react-router-dom'
import { Activity } from 'lucide-react'

function Footer() {
    return (
        <footer className="w-full px-6 py-5 border-t border-white/[0.06] bg-background-dark/90 backdrop-blur-md flex-shrink-0 mt-auto">
            <div className="max-w-[1440px] mx-auto flex flex-col sm:flex-row justify-between items-center gap-4 text-xs text-slate-500">
                <div className="flex flex-wrap items-center justify-center sm:justify-start gap-x-6 gap-y-2">
                    <span className="font-mono text-[11px] text-slate-400">
                        © {new Date().getFullYear()} SOLEMNSTATS
                    </span>
                    <Link className="hover:text-slate-200 transition-colors" to="/meta-report">
                        Meta Report
                    </Link>
                    <Link className="hover:text-slate-200 transition-colors" to="/league">
                        League
                    </Link>
                    <Link className="hover:text-slate-200 transition-colors" to="/market">
                        Market
                    </Link>
                </div>
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/[0.03] border border-white/[0.07] font-mono text-[11px] text-slate-400">
                    <Activity className="w-3.5 h-3.5 text-primary" />
                    <span>Hypergeometric Engine</span>
                    <span className="text-primary font-semibold">v2.1</span>
                </div>
            </div>
        </footer>
    )
}

export default Footer
