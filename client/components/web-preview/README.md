# Web Preview

This component facilitates the display of iframed content. Basic usage is:

```jsx
<WebPreview
	showPreview={ this.showPreview() }
	onClose={ this.hidePreview }
	previewUrl={ this.getUrlToIframe() }
/>
```

### Props

- `isContentOnly`: Render the preview inline instead of in a modal.
- `belowToolbar`: Additional elements to display below the toolbar.
- `disableTabbing`: Prevents tabbing into the iframe.
- `showPreview`: Display the preview.
- `showExternal`: Show external link button.
- `showUrl`: Show external link with clipboard input.
- `showClose`: Show close button.
- `showSEO`: Show SEO button.
- `showDeviceSwitcher`: Show device viewport switcher.
- `showEdit`: Show edit button.
- `showEditHeaderLink`: Show edit the header link button.
- `editUrl`: The URL for the edit button.
- `previewUrl`: The URL that should be displayed in the iframe.
- `externalUrl`: The URL for the external link button.
- `previewMarkup`: The markup to display in the iframe.
- `defaultViewportDevice`: The viewport device to show initially.
- `children`: Elements to render on the right side of the toolbar.
- `onLoad`: The function to call when the iframe is loaded. Will be passed the iframe document object. Only called if using previewMarkup.
- `onLocationUpdate`: Called when the iframe's location updates.
- `onClose`: Called when the preview is closed, either via the 'X' button or the escape key.
- `onEdit`: Called when the edit button is clicked.
- `loadingMessage`: Optional loading message to display during loading.
- `iframeTitle`: The iframe's title element, used for accessibility purposes.
- `hasSidebar`: Makes room for a sidebar if desired.
- `onDeviceUpdate`: Called with the device when the preview mounts and when the user switches device. Only works with `isContentOnly`, since the modal uses its own callback.
- `frontPageMetaDescription`: The site/post description passed to the SeoPreviewPane.
- `overridePost`: A post object used to override the selected post in the SEO preview.
- `toolbarComponent`: A component to render instead of the default toolbar, e.g. `toolbarComponent={ PreviewToolbar }`.
- `fetchpriority`: iframe's fetchpriority.
- `autoHeight`: Set height based on page content. This requires the page to post its dimensions as a message.
- `isStickyToolbar`: Whether the toolbar is sticky.
- `fixedViewportWidth`: Fixes the viewport width of the iframe if provided.
- `inlineCss`: Injects CSS in the iframe after the content is loaded.
- `scrollToSelector`: Uses the CSS selector to scroll to it.
- `disableTimeoutRedirect`: Disables the redirect that happens on a timeout.
- `themeId`
- `themeOptions`

---

## WithPreviewProps

This is a helper [function-as-children] component responsible for computing props to be used to create a _link_ to a given URL. The point, however, is that this will attempt to render that resource inside WebPreview if the right conditions (_cf._ below) are met. If they aren't met, the fallback is to treat the link as external and open it in a new window.

### Constraints

Calypso is meant to be run over HTTPS when in production. Since WebPreview uses iframes internally, this requires that any URL to be loaded in the iframe be also loaded **via HTTPS** in order to avoid Mixed Content browser errors. Furthermore, WebPreview is designed for **viewing internal resources** — _e.g.,_ the front end of a site — and not the broader Web.

### Usage

With those constraints in mind, usage is the following:

```jsx
<WithPreviewProps url={ myFrontEndPreview } isPreviewable={ isMySitePreviewable }>
	{ ( props ) => (
		<Button { ...props } icon={ isMySitePreviewable ? 'visible' : 'external' }>
			View Site
		</Button>
	) }
</WithPreviewProps>
```

`isPreviewable` should be a boolean to determine whether the URL should be loaded in WebPreview or externally. Bear in mind that not all front-end links are previewable — Jetpack sites, for instance, may not be supported for a number of reasons, including absent HTTPS support. As of this writing, a suggestion is to rely on the `isSitePreviewable` (state/sites/selectors) selector:

```jsx
const isPreviewable = isSitePreviewable( state, siteId );

<WithPreviewProps url={ url } isPreviewable={ isPreviewable }>
	{ ( props ) => {
		/*...*/
	} }
</WithPreviewProps>;
```

[function-as-children]: https://medium.com/merrickchristensen/function-as-child-components-5f3920a9ace9
