import { LGTVControlsPlatform, PLUGIN_NAME, PLATFORM_NAME } from './lib/platform.js';

export default (api) => {
  api.registerPlatform(PLUGIN_NAME, PLATFORM_NAME, LGTVControlsPlatform);
};
