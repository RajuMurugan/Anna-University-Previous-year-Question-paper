// Copy into app/api/pyqs/[action]/route.js (or src/app/api/pyqs/[action]/route.js).
// Copy backend/ alongside app/ (or alongside src/app/ if using src/).
import {handlePyqRequest} from '../../../../backend/pyq-api.mjs';
import {isAuthenticated} from '../../../../backend/auth.mjs';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export function GET(request){return handlePyqRequest(request,{isAuthenticated});}
export function OPTIONS(request){return handlePyqRequest(request,{isAuthenticated});}
