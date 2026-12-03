import type { Metadata } from 'next';
import './globals.css';
import './commercial-planning.css';
export const metadata: Metadata = { title: 'RitClean · Gestão de projetos', description: 'Um espaço para organizar seu time, acompanhar projetos e criar no mesmo ritmo.', icons: { icon: '/favicon.svg' } };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) { return <html lang="pt-BR"><body>{children}</body></html>; }
