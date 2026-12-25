import { configure } from "@solidjs/testing-library";

// Parts loaded on demand can take over a second on a busy machine.
configure({ asyncUtilTimeout: 4000 });
