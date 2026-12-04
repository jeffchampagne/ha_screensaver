# Screensaver

A tablet page for Immich photos and Home Assistant weather. The configuration panel asks for the Home Assistant URL, the token, the Immich URL, the Immich key, and the port. Those secrets start blank, which leaves the page in demo mode.

Entity ids are not part of this add-on. On the setup page, pick the indoor temperature, weather, sun, and optional moon entities. Moon starts blank, and the page computes the phase.

The page is http://<home-assistant-host>:8787/
The editor is http://<home-assistant-host>:8787/edit
Setup is http://<home-assistant-host>:8787/setup

A blank ha_url uses http://127.0.0.1:8123, because this add-on uses the host network. The supervisor proxy rejects a Home Assistant long-lived token, so the entity list is loaded from core on this host. ha_token is still required for live data.

Immich names that only Tailscale MagicDNS knows are looked up there when the system DNS has no record.

The Immich API key is created in Immich under Account Settings, API Keys. It needs album read, asset read, and asset view. Asset view is what returns the picture. Album read and asset read alone are not enough. No upload, edit, delete, share, download, or admin.
