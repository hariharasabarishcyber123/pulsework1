import { Link } from 'react-router-dom';
import { Zap } from 'lucide-react';

export default function Logo({ to = '/' }) {
  return (
    <Link to={to} className="flex items-center gap-2 text-lg font-bold">
      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-500 to-violet-600 text-white"><Zap className="h-4 w-4" /></span>
      <span>Pulse<span className="text-primary">Works</span>-AI</span>
    </Link>
  );
}
