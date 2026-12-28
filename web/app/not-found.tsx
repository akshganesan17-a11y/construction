import { ButtonLink, Empty } from "./ui/basics";
export default function NotFound() { return <main className="center"><Empty icon="alert" title="We can’t find that page" action={<ButtonLink variant="primary" href="/">Go to Home</ButtonLink>}>The link may be old or mistyped.</Empty></main>; }
