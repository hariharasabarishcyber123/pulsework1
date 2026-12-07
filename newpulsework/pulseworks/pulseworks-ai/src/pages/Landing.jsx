import { Link } from 'react-router-dom';
import { ArrowRight, BarChart3, CheckCircle2, ListTodo, ShieldCheck, Users, Zap } from 'lucide-react';
import SystemBanner from '@/components/SystemBanner';
import Logo from '@/components/Logo';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';

const features = [
  { icon: ListTodo, title: 'Smart Task Management', text: 'Create, assign, prioritise and track tasks with clear statuses and due dates.' },
  { icon: Users, title: 'Team Collaboration', text: 'Assign work to employees and keep everyone aligned in one workspace.' },
  { icon: BarChart3, title: 'Live Dashboard', text: 'Instant insight into pending, in-progress and completed work.' },
  { icon: ShieldCheck, title: 'Secure by Design', text: 'Helmet headers, strict CORS, input sanitisation and hashed passwords.' },
  { icon: Zap, title: 'Fast & Responsive', text: 'Built with React and Tailwind for a smooth experience on every device.' },
  { icon: CheckCircle2, title: 'Validated Forms', text: 'React Hook Form + Zod give instant, friendly validation feedback.' },
];

export default function Landing() {
  return (
    <div className="min-h-screen">
      <SystemBanner />
      <header className="sticky top-0 z-30 border-b bg-card/90 backdrop-blur">
        <div className="mx-auto flex max-w-[1280px] items-center justify-between px-4 py-3">
          <Logo />
          <nav className="hidden items-center gap-6 text-sm font-medium text-muted-foreground md:flex">
            <a href="#features" className="hover:text-foreground">Features</a>
            <a href="#how" className="hover:text-foreground">How it works</a>
            <a href="#testimonials" className="hover:text-foreground">Testimonials</a>
          </nav>
          <div className="flex gap-2">
            <Button asChild variant="ghost" size="sm"><Link to="/login">Login</Link></Button>
            <Button asChild size="sm"><Link to="/register">Register</Link></Button>
          </div>
        </div>
      </header>

      <section className="relative overflow-hidden bg-gradient-to-b from-indigo-50 via-background to-background">
        <div className="mx-auto max-w-4xl px-4 py-20 text-center sm:py-28">
          <span className="inline-flex items-center gap-2 rounded-full border bg-card px-3 py-1 text-xs font-medium text-primary shadow-sm"><Zap className="h-3.5 w-3.5" />AI-powered workforce management</span>
          <h1 className="mt-6 text-4xl font-extrabold tracking-tight sm:text-6xl"><span className="bg-gradient-to-r from-indigo-500 to-violet-600 bg-clip-text text-transparent">Work that fits the way you think.</span></h1>
          <p className="mx-auto mt-6 max-w-2xl text-lg text-muted-foreground">Turn notes, syllabi and team ideas into clear plans with AI-assisted task planning for students and small teams.</p>
          <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
            <Button asChild size="lg"><Link to="/register">Get Started Free <ArrowRight className="h-4 w-4" /></Link></Button>
            <Button asChild size="lg" variant="outline"><a href="#how">See how it works</a></Button>
          </div>
        </div>
      </section>

      <section id="features" className="mx-auto max-w-[1280px] px-4 py-16">
        <div className="mx-auto mb-10 max-w-2xl text-center">
          <h2 className="text-3xl font-bold">Everything you need to stay on track</h2>
          <p className="mt-2 text-muted-foreground">Key functionalities of PulseWorks-AI.</p>
        </div>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {features.map(({ icon: Icon, title, text }) => (
            <Card key={title} className="transition-all hover:-translate-y-1 hover:shadow-lg">
              <CardContent className="p-6">
                <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-lg bg-accent text-primary"><Icon className="h-5 w-5" /></div>
                <h3 className="font-semibold">{title}</h3>
                <p className="mt-1 text-sm text-muted-foreground">{text}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      <section id="how" className="bg-card py-16">
        <div className="mx-auto grid max-w-[1280px] gap-8 px-4 text-center md:grid-cols-3">
          {['Create an account', 'Add and assign tasks', 'Track progress on the dashboard'].map((s, i) => (
            <div key={s}><div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-primary text-lg font-bold text-primary-foreground">{i + 1}</div><p className="mt-3 font-medium">{s}</p></div>
          ))}
        </div>
      </section>

      <section id="testimonials" className="mx-auto max-w-[1280px] px-4 py-16">
        <div className="grid gap-5 md:grid-cols-3">
          {[
            ['“PulseWork turned my semester plan into tasks I could actually follow.”', 'Student project lead'],
            ['“Our small team finally sees deadlines and ownership in one calm workspace.”', 'Startup operations'],
            ['“The AI draft saves setup time without making decisions for us.”', 'Course team'],
          ].map(([quote, role]) => <Card key={role}><CardContent className="p-6"><p className="font-medium">{quote}</p><p className="mt-3 text-sm text-muted-foreground">{role}</p></CardContent></Card>)}
        </div>
      </section>
      <section id="cta" className="mx-auto max-w-[1280px] px-4 py-16">
        <div className="rounded-2xl bg-gradient-to-r from-indigo-600 to-violet-600 px-6 py-12 text-center text-white">
          <h2 className="text-3xl font-bold">Ready to boost your team's productivity?</h2>
          <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
            <Button asChild size="lg" variant="secondary"><Link to="/register">Create Account</Link></Button>
            <Button asChild size="lg" variant="outline" className="border-white/40 bg-transparent text-white hover:bg-white/10 hover:text-white"><Link to="/login">Login</Link></Button>
          </div>
        </div>
      </section>
      <footer className="border-t py-6 text-center text-sm text-muted-foreground">© {new Date().getFullYear()} PulseWorks-AI. All rights reserved.</footer>
    </div>
  );
}
