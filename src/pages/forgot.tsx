import { EmailPage } from "../Auth";
import { plainPage } from "../shell";

plainPage(<EmailPage title="Reset your password" lead="We'll email you a link that works once." endpoint="/api/v1/auth/forgot" done="If that address has an account, a reset link is on its way." cta="Send reset link" noEmail="This server doesn't send email. Ask an admin of this server for a reset link." />);
