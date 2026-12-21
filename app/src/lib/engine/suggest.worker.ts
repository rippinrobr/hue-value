// Finds a palette away from the screen: it scores every pair of tubes, which takes a moment.
import { suggestPalette, type SuggestRequest } from './suggest';

self.onmessage = (event: MessageEvent<SuggestRequest>) => {
	(self as unknown as Worker).postMessage(suggestPalette(event.data));
};
