import { EmailPage } from "../Auth";
import { plainPage } from "../shell";

plainPage(<EmailPage title="Sign in by email" lead="We'll email you a link that works once." endpoint="/api/v1/auth/magic" done="If that address has an account, a sign-in link is on its way." cta="Send sign-in link" noEmail="This server doesn't send email. Sign in with your password, or ask an admin for a reset link." />);
