import { PageHead } from '../components/ui.jsx'
import { Needs } from './Admin.jsx'

// A charity keeps its own need up to date: how many meals, by when, and what food it accepts.
export default function OwnNeeds() {
  return (
    <>
      <PageHead kicker="احتياجاتنا" title="محتاجين إيه؟">كل ما الاحتياج يبقى محدّث، المطاعم القريبة هتلاقيكم أسرع في الترشيحات.</PageHead>
      <Needs own />
    </>
  )
}
