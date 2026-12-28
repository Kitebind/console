import { Button } from "@/components/ui/button";
import { Head } from "../Auth";
import { plainPage } from "../shell";

plainPage(<><Head title="Page not found">The address may be mistyped, or the page has moved.</Head><Button asChild><a href="/">Go to the console</a></Button></>);
