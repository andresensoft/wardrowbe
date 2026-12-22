export type ApiKeyScope =
  | 'items:read'
  | 'items:write'
  | 'images:read'
  | 'images:process'
  | 'outfits:read'
  | 'ai:use';

// messageKey is the name under settings.apiKeys.scopes.
export const SCOPE_OPTIONS: Array<{ value: ApiKeyScope; messageKey: string }> = [
  { value: 'items:read', messageKey: 'itemsRead' },
  { value: 'items:write', messageKey: 'itemsWrite' },
  { value: 'images:read', messageKey: 'imagesRead' },
  { value: 'images:process', messageKey: 'imagesProcess' },
  { value: 'outfits:read', messageKey: 'outfitsRead' },
  { value: 'ai:use', messageKey: 'aiUse' },
];
