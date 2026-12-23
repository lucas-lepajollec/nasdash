import { ALL_WIDTHS, defineWidget } from '../define';

export default defineWidget({
  type: 'music-playlists', group: 'music', icon: 'lucide:ListMusic',
  nameKey: 'widget.music-playlists.name', descriptionKey: 'widget.music-playlists.description',
  access: { permission: 'media' }, settingsTab: 'widget-media',
  sizes: { formats: ALL_WIDTHS, default: 8, minPx: 150, h: 300 },
  defaultSettings: {},
});
