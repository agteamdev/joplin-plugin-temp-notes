// Makes `import 'api'` and `import 'api/types'` resolve to the fake API when the compiled tests run.
// Import this file first in every test.
import Module = require('module');
import * as path from 'path';

const anyModule = Module as any;
const original = anyModule._resolveFilename;
anyModule._resolveFilename = function(request: string, ...rest: any[]) {
	if (request === 'api') request = path.join(__dirname, 'api');
	else if (request === 'api/types') request = path.join(__dirname, 'types');
	return original.call(this, request, ...rest);
};
