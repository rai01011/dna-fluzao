import { scriptVigia } from '@/lib/vigia'

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: scriptVigia('área do cliente') }} />
      {children}
    </>
  )
}
