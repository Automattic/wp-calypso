/**
 * @vitest-environment jsdom
 */
import { safeImageUrl as safeImageUrlFake } from '@automattic/calypso-url';
import { flow } from '@automattic/js-utils';
import { vi } from 'vitest';
import convertVideoPressBlocks from '../rule-content-convert-videopress-blocks';
import detectMedia from '../rule-content-detect-media';
import detectPolls from '../rule-content-detect-polls';
import detectSurveys from '../rule-content-detect-surveys';
import { disableAutoPlayOnMedia, disableAutoPlayOnEmbeds } from '../rule-content-disable-autoplay';
import linkJetpackCarousels from '../rule-content-link-jetpack-carousels';
import makeEmbedsSafe from '../rule-content-make-embeds-safe';
import makeImagesSafe from '../rule-content-make-images-safe';
import makeContentLinksSafe from '../rule-content-make-links-safe';
import removeElementsBySelector from '../rule-content-remove-elements-by-selector';
import removeEventHandlers from '../rule-content-remove-event-handlers';
import removeStyles from '../rule-content-remove-styles';
import createBetterExcerpt from '../rule-create-better-excerpt';
import decodeEntities from '../rule-decode-entities';
import keepValidImages from '../rule-keep-valid-images';
import makeLinksSafe from '../rule-make-links-safe';
import makeSiteIDSafeForAPI from '../rule-make-site-id-safe-for-api';
import pickCanonicalImage from '../rule-pick-canonical-image';
import pickPrimaryTag from '../rule-pick-primary-tag';
import preventWidows from '../rule-prevent-widows';
import safeImageProperties from '../rule-safe-image-properties';
import stripHtml from '../rule-strip-html';
import withContentDOM from '../rule-with-content-dom';
import { domForHtml, externalLinkParagraph } from '../utils';

vi.mock( '@automattic/calypso-url', async () => ( {
	...( await vi.importActual( '@automattic/calypso-url' ) ),
	safeImageUrl: ( await vi.importActual( './mocks/lib/safe-image-url' ) ).default,
} ) );

describe( 'index', () => {
	test( 'should leave an empty object alone', () => {
		const allTransforms = flow(
			decodeEntities,
			stripHtml,
			preventWidows,
			makeSiteIDSafeForAPI,
			pickPrimaryTag,
			safeImageProperties( 200 ),
			withContentDOM(),
			withContentDOM( [
				removeStyles,
				makeImagesSafe( 300 ),
				makeEmbedsSafe,
				detectMedia,
				makeContentLinksSafe,
			] ),
			createBetterExcerpt,
			pickCanonicalImage,
			keepValidImages( 1, 1 )
		);

		const normalized = allTransforms( {} );
		expect( normalized ).toEqual( {} );
	} );

	test( 'can decode entities', () => {
		const post = {
			title: 'title <i>&amp; bar</i>',
			excerpt: 'excerpt &amp; bar',
			author: {
				name: 'author &amp; <b>bar</b>',
			},
		};

		const normalized = decodeEntities( post );
		expect( normalized ).toEqual( {
			title: 'title <i>& bar</i>',
			excerpt: 'excerpt & bar',
			author: {
				name: 'author & <b>bar</b>',
			},
		} );
	} );

	test( 'can prevent widows', () => {
		const post = {
			excerpt: 'this is a longer excerpt bar',
		};

		const normalized = preventWidows( post );
		expect( normalized ).toEqual( {
			excerpt: 'this is a longer excerpt\xA0bar',
		} );
	} );

	test( 'can prevent widows in empty strings', () => {
		const post = {
			excerpt: '   ',
		};

		const normalized = preventWidows( post );
		expect( normalized ).toEqual( {
			excerpt: '',
		} );
	} );

	test( 'can remove html tags', () => {
		const post = {
			title: 'title <b>bar</b>',
			excerpt: 'excerpt <b style="foo">bar</style>',
			author: {
				name: 'author <b>b<i>a</i>r</b>',
			},
		};

		const normalized = stripHtml( post );
		expect( normalized ).toEqual( {
			title: 'title bar',
			excerpt: 'excerpt bar',
			author: {
				name: 'author bar',
			},
		} );
	} );

	describe( 'makeSiteIDSafeForAPI', () => {
		test( 'can make siteIDs into strings', () => {
			const post = {
				site_id: 12345,
			};
			const normalized = makeSiteIDSafeForAPI( post );
			expect( normalized.normalized_site_id ).toBe( '12345' );
		} );

		test( 'can normalized the site_id for the api by replacing :: with /', () => {
			const post = {
				site_id: 'foo::bar',
			};
			const normalized = makeSiteIDSafeForAPI( post );
			expect( normalized.normalized_site_id ).toBe( 'foo/bar' );
			expect( normalized.site_id ).toBe( 'foo::bar' );
		} );
	} );

	describe( 'safeImageProperties', () => {
		test( 'can make image properties safe', () => {
			const post = {
				author: {
					avatar_URL: 'http://example.com/me.jpg',
				},
				featured_image: 'http://foo.bar/',
				featured_media: {
					uri: 'http://example.com/media.jpg',
					type: 'image',
				},
				post_thumbnail: {
					URL: 'http://example.com/thumb.jpg',
					height: 1000,
					width: 1000,
					mime_type: '',
				},
				attachments: {
					1234: {
						mime_type: 'image/png',
						URL: 'http://example.com/media.jpg',
					},
					3456: {
						mime_type: 'text/text',
						URL: 'http://example.com/media.jpg',
					},
				},
			};
			const normalized = safeImageProperties( 200 )( post );
			expect( normalized.author.avatar_URL ).toBe(
				'http://example.com/me.jpg-SAFE?quality=80&strip=info&w=200'
			);
			expect( normalized.featured_image ).toBe(
				'http://foo.bar/-SAFE?quality=80&strip=info&w=200'
			);
			expect( normalized.post_thumbnail.URL ).toBe(
				'http://example.com/thumb.jpg-SAFE?quality=80&strip=info&w=200'
			);
			expect( normalized.featured_media.uri ).toBe(
				'http://example.com/media.jpg-SAFE?quality=80&strip=info&w=200'
			);
			expect( normalized.attachments[ '1234' ].URL ).toBe(
				'http://example.com/media.jpg-SAFE?quality=80&strip=info&w=200'
			);
			expect( normalized.attachments[ '3456' ].URL ).toBe( 'http://example.com/media.jpg' );
		} );

		test( 'will ignore featured_media that is not of type "image"', () => {
			const post = {
				featured_media: {
					uri: 'http://example.com/media.jpg',
				},
			};
			const normalized = safeImageProperties( 200 )( post );
			expect( normalized.featured_media.uri ).toBe( 'http://example.com/media.jpg' );
		} );

		test( 'falls back to post_thumbnail when featured_image cannot be made safe', () => {
			const post = {
				// The `?ad` param makes the mocked safeImageUrl return null, mirroring
				// how the real safeImageUrl rejects external URLs with non-resize query
				// strings (e.g. `?wsr` appended by WebP-delivery plugins).
				featured_image: 'http://foo.bar/image.webp?ad=1',
				post_thumbnail: {
					URL: 'http://example.com/thumb.jpg',
					height: 1000,
					width: 1000,
					mime_type: '',
				},
			};
			const normalized = safeImageProperties( 200 )( post );
			expect( normalized.featured_image ).toBe(
				'http://example.com/thumb.jpg-SAFE?quality=80&strip=info&w=200'
			);
		} );

		test( 'does not fabricate a featured_image from post_thumbnail when none was set', () => {
			const post = {
				post_thumbnail: {
					URL: 'http://example.com/thumb.jpg',
					height: 1000,
					width: 1000,
					mime_type: '',
				},
			};
			const normalized = safeImageProperties( 200 )( post );
			expect( normalized.featured_image ).toBeUndefined();
		} );
	} );

	describe( 'pickPrimaryTag', () => {
		test( 'can pick the primary tag by taking the tag with the highest post_count as the primary', () => {
			const post = {
				tags: {
					first: {
						name: 'first',
						post_count: 2,
					},
					second: {
						name: 'second',
						post_count: 200,
					},
				},
			};

			const normalized = pickPrimaryTag( post );
			expect( normalized.primary_tag ).toEqual( post.tags.second );
		} );

		test( 'can pick the primary tag by taking the first tag as primary if there is a tie', () => {
			const post = {
				tags: {
					first: {
						name: 'first',
						post_count: 200,
					},
					second: {
						name: 'second',
						post_count: 200,
					},
				},
			};

			const normalized = pickPrimaryTag( post );
			expect( normalized.primary_tag ).toEqual( post.tags.first );
		} );
	} );

	describe( 'content.disableAutoPlayOnMediaShortcodes', () => {
		test( 'should strip autoplay attributes from video and add controls and preload', () => {
			const post = {
				content: '<video autoplay="1"></video>',
			};
			const normalized = withContentDOM( [ disableAutoPlayOnMedia ] )( post );
			expect( normalized ).toEqual( {
				content: '<video preload="metadata" controls=""></video>',
			} );
		} );

		test( 'should strip autoplay attributes from audio and add preload', () => {
			const post = {
				content: '<audio autoplay="1"></audio>',
			};
			const normalized = withContentDOM( [ disableAutoPlayOnMedia ] )( post );
			expect( normalized ).toEqual( { content: '<audio preload="metadata"></audio>' } );
		} );

		test( 'should strip autoplay like attributes from iframes', () => {
			const post = { content: '<iframe src="https://example.com/?autoplay=1"></iframe>' };
			const normalized = withContentDOM( [ disableAutoPlayOnEmbeds ] )( post );
			expect( normalized.content ).toBe(
				'<iframe src="https://example.com/?autoplay=0"></iframe>'
			);
		} );

		test( 'should strip multiple autoplay like attributes from iframes', () => {
			const post = {
				content: '<iframe src="https://example.com/?autoplay=1&autoplay=2"></iframe>',
			};
			const normalized = withContentDOM( [ disableAutoPlayOnEmbeds ] )( post );
			expect( normalized.content ).toBe(
				'<iframe src="https://example.com/?autoplay=0"></iframe>'
			);
		} );

		test( 'should reduce multiple autoplay like attributes to one value', () => {
			const post = {
				content: '<iframe src="https://example.com/?autoplay=0&autoplay=2"></iframe>',
			};
			const normalized = withContentDOM( [ disableAutoPlayOnEmbeds ] )( post );
			expect( normalized.content ).toBe(
				'<iframe src="https://example.com/?autoplay=0"></iframe>'
			);
		} );
	} );

	describe( 'the content normalizer (withContentDOM)', () => {
		test( 'should not call nested transforms if content is blank', () => {
			function failIfCalledTransform() {
				throw new Error( 'should not have been called' );
			}

			const post = {
				content: '',
			};

			const normalized = withContentDOM( [ failIfCalledTransform ] )( post );
			expect( normalized ).toEqual( post );
		} );

		test( 'should provide a DOM parameter to withContentDOM transforms', () => {
			function detectTimeTransform( post, dom ) {
				expect( dom ).toBeTruthy();
				expect( dom.querySelectorAll( 'time' ) ).toHaveLength( 1 );
				return post;
			}
			const post = {
				content: '<time>now</time>',
			};
			const normalized = withContentDOM( [ detectTimeTransform ] )( post );
			expect( normalized ).toBeTruthy();
		} );

		describe( 'with sanitizers', () => {
			// An HTML `xmp` keeps its contents as text, but serialized inside an `svg` it is parsed
			// again as an SVG element, and the `img` in its text breaks out as a real element.
			function appendXmpToSvg( post, dom ) {
				const xmp = dom.ownerDocument.createElement( 'xmp' );
				xmp.textContent = '<img src="https://example.com/x" onerror="alert(1)">';
				dom.querySelector( 'svg' ).appendChild( xmp );
				return post;
			}

			function render( html ) {
				const container = document.createElement( 'div' );
				container.innerHTML = html;
				return container;
			}

			test( 'applies them to the parse the browser makes of the serialized content', () => {
				const post = { content: '<svg><g></g></svg>' };

				const unchecked = withContentDOM( [ appendXmpToSvg ] )( { ...post } );
				expect( render( unchecked.content ).querySelector( '[onerror]' ) ).not.toBeNull();

				const checked = withContentDOM( [ appendXmpToSvg ], [ removeEventHandlers ] )( post );
				expect( render( checked.content ).querySelector( '[onerror]' ) ).toBeNull();
			} );

			test( 'returns markup that a parse rearranges in its settled form', () => {
				function wrapInDiv( post, dom ) {
					const div = dom.ownerDocument.createElement( 'div' );
					div.textContent = 'b';
					dom.querySelector( 'p' ).appendChild( div );
					return post;
				}
				const post = { content: '<p>a</p>' };

				const normalized = withContentDOM( [ wrapInDiv ], [ removeEventHandlers ] )( post );

				expect( normalized.content ).toBe( '<p>a</p><div>b</div><p></p>' );
			} );

			test( 'renders content that never settles as text', () => {
				let round = 0;
				function neverSettles( post, dom ) {
					dom.querySelector( 'p' )?.setAttribute( 'data-round', String( round++ ) );
					return post;
				}
				const post = { content: '<p>a &lt;b&gt;</p>' };

				const normalized = withContentDOM( [], [ neverSettles ] )( post );

				expect( normalized.content ).toBe( 'a &lt;b&gt;' );
			} );
		} );
	} );

	describe( 'content.removeStyles', () => {
		test( 'can strip style attributes and style elements', () => {
			const post = {
				content: '<style>.foo{}</style><div style="width: 100000px">some content</div>',
			};
			const normalized = withContentDOM( [ removeStyles ] )( post );
			expect( normalized.content ).toBe( '<div>some content</div>' );
		} );

		test( 'can strip align attributes from non images', () => {
			const post = {
				content: '<div align="left"><img align="right" />some content</div>',
			};
			const normalized = withContentDOM( [ removeStyles ] )( post );
			expect( normalized.content ).toBe( '<div><img align="right">some content</div>' );
		} );

		test( 'keeps gallery sizing but not style elements', () => {
			const post = {
				content:
					'<div class="gallery" style="width: 100000px"><style>.gallery{}</style><div style="width:100px">some content</div></div>',
			};
			const normalized = withContentDOM( [ removeStyles ] )( post );
			expect( normalized.content ).toBe(
				'<div class="gallery" style="width: 100000px;">' +
					'<div style="width: 100px;">some content</div></div>'
			);
		} );

		test( 'leaves twitter emdeds intact', () => {
			const post = {
				content:
					'<div class="embed-twitter"><blockquote class="twitter-tweet"><p lang="en" dir="ltr"></p></blockquote><script async="" src="//platform.twitter.com/widgets.js" charset="utf-8"></script></div>',
			};
			const normalized = withContentDOM( [ removeStyles ] )( post );
			expect( normalized.content ).toBe(
				'<div class="embed-twitter"><blockquote class="twitter-tweet">' +
					'<p lang="en" dir="ltr"></p></blockquote>' +
					'<script async="" src="//platform.twitter.com/widgets.js" charset="utf-8"></script></div>'
			);
		} );

		test( 'leaves instagram emdeds intact', () => {
			const post = {
				content:
					'<blockquote class="instagram-media" style="background:#FFF;"><div style="padding:8px;"><p style="margin:8px 0 0 0;"> <a style="color:#000;"></a></p></div></blockquote>',
			};
			const normalized = withContentDOM( [ removeStyles ] )( post );
			expect( normalized.content ).toBe(
				'<blockquote class="instagram-media" style="background: #FFF;">' +
					'<div style="padding: 8px;">' +
					'<p style="margin: 8px 0 0 0;"> <a style="color: #000;"></a></p>' +
					'</div>' +
					'</blockquote>'
			);
		} );

		test( 'keeps text styles on elements with text-transform', () => {
			const post = {
				content:
					'<div style="color: red; text-transform: uppercase; font-size: 16px;">Hello World</div>',
			};
			const normalized = withContentDOM( [ removeStyles ] )( post );
			expect( normalized.content ).toBe(
				'<div style="color: red; text-transform: uppercase; font-size: 16px;">Hello World</div>'
			);
		} );

		test( 'keeps text styles on multiple elements with text-transform', () => {
			const post = {
				content:
					'<p style="text-transform: capitalize; color: blue;">First</p><span style="text-transform: lowercase; font-weight: bold;">Second</span>',
			};
			const normalized = withContentDOM( [ removeStyles ] )( post );
			expect( normalized.content ).toBe(
				'<p style="text-transform: capitalize; color: blue;">First</p><span style="text-transform: lowercase; font-weight: bold;">Second</span>'
			);
		} );

		test.each( [
			[
				'positioning',
				'text-transform:none;position:fixed;inset:0;z-index:100000;transform:scale(2);posi\\74ion:fixed;color:#000',
				'text-transform: none; color: #000;',
			],
			[
				'values that move text out of place',
				'text-transform:none;margin-top:-500px;margin-left:calc(cos(180deg) * 50px);margin-bottom:8px;text-indent:2em;letter-spacing:-40px;word-spacing:calc(cos(180deg) * 9px);vertical-align:1000px;vertical-align:middle;box-shadow:0 0 0 999px #fff',
				'text-transform: none; margin-bottom: 8px; text-indent: 2em; vertical-align: middle;',
			],
			[
				'backgrounds that load an image',
				'text-transform:none;background:url(https://example.org/x.png);background-image:image-set("x.png" 1x);background:u\\72l(x.png)',
				'text-transform: none;',
			],
			[
				'color and gradient backgrounds',
				'text-transform:uppercase;color:#fff;background:linear-gradient(135deg,rgb(6,147,227) 0%,#9b51e0 100%);background-color:#000',
				'text-transform: uppercase; color: #fff; background: linear-gradient(135deg,rgb(6,147,227) 0%,#9b51e0 100%); background-color: #000;',
			],
		] )( 'keeps only allowed declarations from %s', ( _, style, expected ) => {
			const normalized = withContentDOM( [ removeStyles ] )( {
				content: `<p style='${ style }'>Text</p>`,
			} );
			expect( normalized.content ).toBe( `<p style="${ expected }">Text</p>` );
			// The rule also runs on its own output until that stops changing.
			expect( withContentDOM( [ removeStyles ] )( normalized ).content ).toBe( normalized.content );
		} );

		test( 'ignores text-transform named in another property', () => {
			const normalized = withContentDOM( [ removeStyles ] )( {
				content: '<p style="transition:text-transform 1s;color:red">Text</p>',
			} );
			expect( normalized.content ).toBe( '<p>Text</p>' );
		} );

		test( 'removes style attribute when no text-transform is present', () => {
			const post = {
				content: '<div style="color: red; font-size: 16px;">Hello World</div>',
			};
			const normalized = withContentDOM( [ removeStyles ] )( post );
			expect( normalized.content ).toBe( '<div>Hello World</div>' );
		} );
	} );

	describe( 'makeLinksSafe', () => {
		test( 'can make links in the post safe', () => {
			const post = { content: '', URL: 'javascript:foo' };
			const normalized = makeLinksSafe( post );
			expect( normalized.URL ).toBe( '' );
		} );
	} );

	describe( 'makeContentLinksSafe', () => {
		const badLinks = [
			'javascript:foo',
			'gopher:uminn.edu',
			'ftp://ftp.example.com',
			'telnet://localhost',
			'feed://example.com',
		];
		badLinks.forEach( ( badLink ) => {
			test( 'can remove javascript: links', () => {
				const post = { content: '<a href="' + badLink + '">hi there</a>' };
				const normalized = withContentDOM( [ makeContentLinksSafe ] )( post );
				expect( normalized.content ).toBe( '<a>hi there</a>' );
			} );
		} );

		test( 'resolves relative links against the post URL', () => {
			const post = {
				URL: 'https://example.com/2020/01/09/a-post/?p=1',
				content:
					'<a href="/2020/01/08/other/">root</a>' +
					'<a href="sibling/">path</a>' +
					'<a href="?page=2">query</a>' +
					'<a href="//cdn.example.org/x">protocol</a>' +
					'<a href="https://other.example.org/">absolute</a>',
			};
			const normalized = withContentDOM( [ makeContentLinksSafe ] )( post );

			expect( normalized.content ).toBe(
				'<a href="https://example.com/2020/01/08/other/">root</a>' +
					'<a href="https://example.com/2020/01/09/a-post/sibling/">path</a>' +
					'<a href="https://example.com/2020/01/09/a-post/?page=2">query</a>' +
					'<a href="https://cdn.example.org/x">protocol</a>' +
					'<a href="https://other.example.org/">absolute</a>'
			);
		} );

		test( 'keeps in-page fragment links as they are', () => {
			const post = {
				URL: 'https://example.com/2020/01/09/a-post/',
				content: '<a href="#section">jump</a>',
			};
			const normalized = withContentDOM( [ makeContentLinksSafe ] )( post );

			expect( normalized.content ).toBe( post.content );
		} );

		test( 'removes unsafe xlink:href from SVG anchors', () => {
			const post = {
				content: '<svg><a xlink:href="javascript:alert(1)"><text>hi there</text></a></svg>',
			};
			const normalized = withContentDOM( [ makeContentLinksSafe ] )( post );

			expect( normalized.content ).toBe( '<svg><a><text>hi there</text></a></svg>' );
		} );

		test( 'keeps safe and relative xlink:href on SVG anchors', () => {
			const post = {
				content:
					'<svg><a xlink:href="https://example.com/"><text>a</text></a>' +
					'<a xlink:href="#frag"><text>b</text></a></svg>',
			};
			const normalized = withContentDOM( [ makeContentLinksSafe ] )( post );

			expect( normalized.content ).toBe( post.content );
		} );

		test( 'removes an unsafe plain href from an SVG anchor', () => {
			const post = {
				content: '<svg><a href="javascript:alert(1)"><text>hi there</text></a></svg>',
			};
			const normalized = withContentDOM( [ makeContentLinksSafe ] )( post );

			expect( normalized.content ).toBe( '<svg><a><text>hi there</text></a></svg>' );
		} );

		test( 'removes an unsafe href from an image map area', () => {
			const post = {
				content:
					'<map name="m"><area shape="default" href="javascript:alert(1)"></map>' +
					'<map name="n"><area shape="default" href="https://example.com/"></map>',
			};
			const normalized = withContentDOM( [ makeContentLinksSafe ] )( post );

			expect( normalized.content ).toBe(
				'<map name="m"><area shape="default"></map>' +
					'<map name="n"><area shape="default" href="https://example.com/"></map>'
			);
		} );

		test.each( [ 'href', 'xlink:href' ] )(
			'removes SVG animations that rewrite %j',
			( attributeName ) => {
				const post = {
					content:
						'<svg><a href="https://example.com/">' +
						`<set attributeName="${ attributeName }" to="javascript:alert(1)"></set>` +
						`<animate attributeName="${ attributeName }" values="javascript:alert(1)"></animate>` +
						'<text>hi there</text></a></svg>',
				};
				const normalized = withContentDOM( [ makeContentLinksSafe ] )( post );

				expect( normalized.content ).toBe(
					'<svg><a href="https://example.com/"><text>hi there</text></a></svg>'
				);
			}
		);

		test( 'keeps a safe plain href on an SVG anchor', () => {
			// SVG 2 anchors use `href` rather than `xlink:href`, and their `href` IDL property is an
			// SVGAnimatedString, so testing it the way an HTML anchor is tested strips safe links.
			const post = {
				content: '<svg><a href="https://example.com/"><text>hi there</text></a></svg>',
			};
			const normalized = withContentDOM( [ makeContentLinksSafe ] )( post );

			expect( normalized.content ).toBe( post.content );
		} );
	} );

	describe( 'content.makeImagesSafe', () => {
		test( 'can route all images through wp-safe-image if no size specified', () => {
			const post = {
				content:
					'<img src="http://example.com/example.jpg"><img src="http://example.com/example2.jpg">',
			};
			const normalized = withContentDOM( [ makeImagesSafe() ] )( post );
			expect( normalized.content ).toBe(
				'<img src="http://example.com/example.jpg-SAFE"><img src="http://example.com/example2.jpg-SAFE">'
			);
		} );

		test( 'updates images with relative sources to use the post domain', () => {
			const post = {
				URL: 'http://example.wordpress.com/?post=123',
				content: '<img src="/example.jpg"><img src="example2.jpg">',
			};
			const normalized = withContentDOM( [ makeImagesSafe() ] )( post );
			expect( normalized.content ).toBe(
				'<img src="http://example.wordpress.com/example.jpg-SAFE">' +
					'<img src="http://example.wordpress.com/example2.jpg-SAFE">'
			);
		} );

		test( 'keeps the query string on relative image sources', () => {
			const post = {
				URL: 'http://example.wordpress.com/2015/01/my-post/',
				content: '<img src="/img.php?id=5">',
			};
			const normalized = withContentDOM( [ makeImagesSafe() ] )( post );
			expect( normalized.content ).toBe(
				'<img src="http://example.wordpress.com/img.php-SAFE?id=5">'
			);
		} );

		test( 'handles relative images with dot segments', () => {
			const post = {
				URL: 'http://example.wordpress.com/2015/01/my-post/',
				content: '<img src="../../../example.jpg">',
			};
			const normalized = withContentDOM( [ makeImagesSafe() ] )( post );
			expect( normalized.content ).toBe(
				'<img src="http://example.wordpress.com/example.jpg-SAFE">'
			);
		} );

		test( 'handles scheme-relative images', () => {
			const post = {
				URL: 'http://example.wordpress.com/2015/01/my-post/',
				content: '<img src="//example.wordpress/example.jpg">',
			};
			const normalized = withContentDOM( [ makeImagesSafe() ] )( post );
			expect( normalized.content ).toBe( '<img src="//example.wordpress/example.jpg-SAFE">' );
		} );

		test( 'handles external scheme-relative images with query params', () => {
			const post = {
				URL: 'https://example.wordpress.com/2015/01/my-post/',
				content:
					'<img src="//example.wp/example.jpg?ad=1&amp;auto=compress&amp;cs=tinysrgb&amp;dpr=2&amp;h=640&amp;w=426">',
			};
			const normalized = withContentDOM( [ makeImagesSafe() ] )( post );
			expect( normalized.content ).toBe(
				'<img src="https://example.wp/example.jpg?ad=1&amp;auto=compress&amp;cs=tinysrgb&amp;dpr=2&amp;h=640&amp;w=426">'
			);
		} );

		test( 'can route all images through photon if a size is specified', () => {
			const post = {
				content:
					'<img src="http://example.com/example.jpg"><img src="http://example.com/example2.jpg">',
			};
			const normalized = withContentDOM( [ makeImagesSafe( 400 ) ] )( post );
			expect( normalized.content ).toBe(
				'<img src="http://example.com/example.jpg-SAFE?quality=80&amp;strip=info&amp;w=400">' +
					'<img src="http://example.com/example2.jpg-SAFE?quality=80&amp;strip=info&amp;w=400">'
			);
		} );

		test( 'can route scheme-relative images through photon if a size is specified', () => {
			const post = {
				content: '<img src="//example.com/example.jpg"><img src="//example.com/example2.jpg">',
			};
			const normalized = withContentDOM( [ makeImagesSafe( 400 ) ] )( post );
			expect( normalized.content ).toBe(
				'<img src="//example.com/example.jpg-SAFE?quality=80&amp;strip=info&amp;w=400">' +
					'<img src="//example.com/example2.jpg-SAFE?quality=80&amp;strip=info&amp;w=400">'
			);
		} );

		test( 'can route images with known size parameters through photon if a size is specified', () => {
			const post = {
				content:
					'<img src="http://example.com/example.jpg?w=10"><img src="http://example.com/example2.jpg?h=10">' +
					'<img src="http://example.com/example3.jpg?fit=full"><img src="http://example.com/example4.jpg?resize=min">',
			};
			const normalized = withContentDOM( [ makeImagesSafe( 400 ) ] )( post );
			expect( normalized.content ).toBe(
				'<img src="http://example.com/example.jpg-SAFE?quality=80&amp;strip=info&amp;w=400">' +
					'<img src="http://example.com/example2.jpg-SAFE?quality=80&amp;strip=info&amp;w=400">' +
					'<img src="http://example.com/example3.jpg-SAFE?quality=80&amp;strip=info&amp;w=400">' +
					'<img src="http://example.com/example4.jpg-SAFE?quality=80&amp;strip=info&amp;w=400">'
			);
		} );

		test( 'can remove images that cannot be made safe', () => {
			safeImageUrlFake.setReturns( null );
			const post = {
				content: '<img width="700" height="700" src="http://example.com/example.jpg?nope">',
			};
			const normalized = withContentDOM( [ makeImagesSafe( 400 ) ] )( post );
			expect( normalized.content ).toBe( '' );
			safeImageUrlFake.undoReturns();
		} );

		test( 'can allow images that cannot be made safe but are from secure hosts', () => {
			safeImageUrlFake.setReturns( null );
			const post = {
				content: '<img width="700" height="700" src="https://example.com/example.jpg?nope">',
			};
			const normalized = withContentDOM( [ makeImagesSafe( 400 ) ] )( post );
			expect( normalized.content ).toBe(
				'<img width="700" height="700" src="https://example.com/example.jpg?nope">'
			);
			safeImageUrlFake.undoReturns();
		} );

		test( 'removes event handlers from content images', () => {
			const post = {
				content: '<img onload="hi" onerror="there" src="http://example.com/example.jpg">',
			};
			const normalized = withContentDOM( [ makeImagesSafe() ] )( post );
			expect( normalized.content ).toBe( '<img src="http://example.com/example.jpg-SAFE">' );
		} );

		test( 'removes srcsets', () => {
			const post = {
				content:
					'<img src="http://example.com/example.jpg" srcset="http://example.com/example-100.jpg 100w, http://example.com/example-600.jpg 600w">',
			};
			const normalized = withContentDOM( [ makeImagesSafe() ] )( post );
			expect( normalized.content ).toBe( '<img src="http://example.com/example.jpg-SAFE">' );
		} );

		test( 'removes invalid srcsets', () => {
			const post = {
				content:
					'<img src="http://example.com/example.jpg" srcset="http://example.com/example-100-and-a-half.jpg 100.5w, http://example.com/example-600.jpg 600w">',
			};
			const normalized = withContentDOM( [ makeImagesSafe() ] )( post );
			expect( normalized.content ).toBe( '<img src="http://example.com/example.jpg-SAFE">' );
		} );
	} );

	describe( 'canonical image picker', () => {
		test( 'can pick the canonical image from images', () => {
			const postRunThroughWaitForImagesToLoad = {
				content_images: [
					null, // null reference
					{
						height: 1,
						width: 1,
					}, // too small
					{
						height: 351,
						width: 5,
					}, // too narrow
					{
						height: 5,
						width: 351,
					}, // too short
					{
						height: 351,
						width: 351,
						src: 'http://example.com/image.jpg',
					}, // YES
					{
						height: 3500,
						width: 3500,
					}, // prefer first that passes
				],
			};

			const normalized = pickCanonicalImage( postRunThroughWaitForImagesToLoad );
			expect( normalized.images ).toEqual( postRunThroughWaitForImagesToLoad.images );
			expect( normalized.canonical_image.uri ).toBe( 'http://example.com/image.jpg' );
		} );

		test( 'will pick featured_image if present and images missing', () => {
			const post = {
				post_thumbnail: {
					URL: 'http://example.com/featured.jpg',
					width: 700,
					height: 200,
				},
			};
			const normalized = pickCanonicalImage( post );
			expect( normalized.canonical_image.uri ).toBe( 'http://example.com/featured.jpg' );
		} );

		test( 'will pick post_thumbnail over featured_image if present and images missing', () => {
			const post = {
				featured_image: 'http://example.com/featured.jpg',
				post_thumbnail: {
					URL: 'http://example.com/thumb.jpg',
					width: 1000,
					height: 1000,
					mime_type: '',
				},
				featured_media: {
					type: 'image',
					uri: 'http://example.com/media.jpg',
				},
			};
			const normalized = pickCanonicalImage( post );
			expect( normalized.canonical_image.uri ).toBe( 'http://example.com/thumb.jpg' );
		} );
	} );

	describe( 'keepValidImages', () => {
		test( 'should filter post.images and post.content_images based on size', () => {
			function fakeImage( width, height ) {
				return { width, height, src: 'http://example.com/giraffe.jpg' };
			}

			const post = {
				images: [ fakeImage( 5, 201 ), fakeImage( 101, 5 ), fakeImage( 100, 200 ) ],
				content_images: [
					fakeImage( 5, 201 ),
					fakeImage( 101, 5 ),
					fakeImage( 100, 200 ),
					fakeImage( 101, 201 ),
				],
			};

			const normalized = keepValidImages( 100, 200 )( post );

			expect( normalized.images ).toHaveLength( 1 );
			expect( normalized.content_images ).toHaveLength( 2 );
		} );

		test( 'should filter post.images and post.content_images for unsafe URLs', () => {
			function fakeImage( src ) {
				return { width: 500, height: 500, src };
			}

			const goodSrc = 'http://example.com/giraffe.jpg';
			// External images with query string parameters that aren't related to image formatting
			// should be omitted
			const badSrc = 'http://example.com/adserver?ad=123456';

			const post = {
				images: [ fakeImage( goodSrc ), fakeImage( goodSrc ), fakeImage( badSrc ) ],
				content_images: [
					fakeImage( goodSrc ),
					fakeImage( goodSrc ),
					fakeImage( goodSrc ),
					fakeImage( badSrc ),
				],
			};

			const normalized = keepValidImages( 100, 200 )( post );

			expect( normalized.images ).toHaveLength( 2 );
			expect( normalized.content_images ).toHaveLength( 3 );
		} );
	} );

	describe( 'content.makeEmbedsSafe', () => {
		test( 'makes iframes safe, rewriting to ssl and sandboxing', () => {
			const post = {
				content: '<iframe src="http://example.com"></iframe>',
			};
			const normalized = withContentDOM( [ makeEmbedsSafe ] )( post );
			expect( normalized.content ).toBe(
				'<iframe src="https://example.com/" sandbox="allow-scripts"></iframe>'
			);
		} );

		test( 'allows trusted sources to be unsandboxed', () => {
			const post = {
				content: '<iframe src="http://spotify.com"></iframe>',
			};
			const normalized = withContentDOM( [ makeEmbedsSafe ] )( post );
			expect( normalized.content ).toBe( '<iframe src="https://spotify.com/"></iframe>' );
		} );

		test( 'applies the right level of sandboxing to specified sources', () => {
			const post = {
				content: '<iframe src="http://youtube.com"></iframe>',
			};
			const normalized = withContentDOM( [ makeEmbedsSafe ] )( post );
			expect( normalized.content ).toBe(
				'<iframe src="https://youtube.com/" sandbox="allow-same-origin allow-scripts allow-popups"></iframe>'
			);
		} );

		test( 'removes srcdoc, which would otherwise override an allowlisted src', () => {
			const post = {
				content:
					'<iframe src="https://youtube.com" srcdoc="&lt;script&gt;alert(1)&lt;/script&gt;"></iframe>',
			};
			const normalized = withContentDOM( [ makeEmbedsSafe ] )( post );

			expect( normalized.content ).toBe(
				'<iframe src="https://youtube.com/" sandbox="allow-same-origin allow-scripts allow-popups"></iframe>'
			);
		} );

		test( 'removes srcdoc from a frame that gets no sandbox at all', () => {
			const post = {
				content:
					'<iframe src="https://spotify.com" srcdoc="&lt;script&gt;alert(1)&lt;/script&gt;"></iframe>',
			};
			const normalized = withContentDOM( [ makeEmbedsSafe ] )( post );

			expect( normalized.content ).toBe( '<iframe src="https://spotify.com/"></iframe>' );
		} );

		test( 'removes iframes whose src resolves to the page itself', () => {
			const post = {
				content:
					'<iframe src=""></iframe><iframe src=" "></iframe><iframe src="#x"></iframe><iframe src="?a"></iframe><iframe src="&#1;#x"></iframe>',
			};
			const normalized = withContentDOM( [ makeEmbedsSafe ] )( post );
			expect( normalized.content ).toBe( '' );
		} );

		test( 'removes an iframe element inside SVG and keeps the rest of the post', () => {
			const post = {
				content: '<p>Text</p><svg><iframe src="https://example.com/"></iframe></svg>',
			};
			const normalized = withContentDOM( [ makeEmbedsSafe ] )( post );
			expect( normalized.content ).toBe( '<p>Text</p><svg></svg>' );
		} );

		test( 'removes objects from external posts', () => {
			const post = {
				is_external: true,
				content:
					'<object data="data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg=="></object>',
			};
			const normalized = withContentDOM( [ makeEmbedsSafe ] )( post );
			expect( normalized.content ).toBe( '' );
		} );

		test( 'removes embeds from external posts', () => {
			const post = {
				is_external: true,
				content: '<embed src="data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==">',
			};
			const normalized = withContentDOM( [ makeEmbedsSafe ] )( post );
			expect( normalized.content ).toBe( '' );
		} );

		test( 'removes objects and embeds from posts not flagged as external or Jetpack', () => {
			// The single-post Reader API sends Jetpack and Atomic posts with `is_external: false`
			// and no `is_jetpack`, so neither flag can be relied on.
			const post = {
				is_external: false,
				content:
					'<p>a</p><object type="text/html" data="https://example.com/x.html"></object>' +
					'<embed src="https://example.com/x.swf">',
			};
			const normalized = withContentDOM( [ makeEmbedsSafe ] )( post );
			expect( normalized.content ).toBe( '<p>a</p>' );
		} );
	} );

	describe( 'content.convertVideoPressBlocks', () => {
		const block = ( tag, wrapper ) =>
			`<${ tag } class="wp-block-video wp-block-embed is-type-video is-provider-videopress">` +
			`<${ wrapper } class="wp-block-embed__wrapper">https://videopress.com/v/abc</${ wrapper }></${ tag }>`;

		test( 'replaces a VideoPress block with an iframe', () => {
			const post = { content: block( 'figure', 'div' ) };
			const normalized = withContentDOM( [ convertVideoPressBlocks ] )( post );

			expect( domForHtml( normalized.content ).querySelector( 'iframe' )?.src ).toBe(
				'https://videopress.com/v/abc'
			);
		} );

		test( 'leaves a VideoPress block marker inside SVG alone', () => {
			const post = { content: `<svg>${ block( 'g', 'text' ) }</svg>` };
			const normalized = withContentDOM( [ convertVideoPressBlocks ] )( { ...post } );

			expect( normalized.content ).toBe( post.content );
		} );
	} );

	describe( 'content.detectMedia', () => {
		test( 'detects an iframe that has an SVG ancestor', () => {
			const post = {
				content:
					'<svg><foreignObject><iframe width="100" height="50" src="https://youtube.com">' +
					'</iframe></foreignObject></svg>',
			};
			const normalized = withContentDOM( [ detectMedia ] )( post );

			expect( normalized.content_embeds ).toHaveLength( 1 );
		} );

		test( 'detects "allowed" iframes', () => {
			const post = {
				content: '<iframe width="100" height="50" src="https://youtube.com"></iframe>',
			};
			const normalized = withContentDOM( [ detectMedia ] )( post );
			expect( normalized.content_embeds ).toHaveLength( 1 );

			const embed = normalized.content_embeds[ 0 ];
			expect( embed.iframe ).toBe(
				'<iframe width="100" height="50" src="https://youtube.com"></iframe>'
			);
			expect( embed.height ).toBe( 50 );
			expect( embed.width ).toBe( 100 );
			expect( embed.type ).toBeNull();
			expect( embed.aspectRatio ).toBe( 2 );
		} );

		test( 'detects images intermixed with embeds and in the correct order', () => {
			const post = {
				content:
					'<img src="example1.png" /> <iframe src="https://vimeo.com/v/hi"></iframe> <img src="example2.png" />',
			};
			const normalized = withContentDOM( [ detectMedia ] )( post );
			expect( normalized.content_media ).toHaveLength( 3 );
			expect( normalized.content_images ).toHaveLength( 2 );
			expect( normalized.content_embeds ).toHaveLength( 1 );
			expect( normalized.content_media[ 0 ] ).toBe( normalized.content_images[ 0 ] );
			expect( normalized.content_media[ 1 ] ).toBe( normalized.content_embeds[ 0 ] );
			expect( normalized.content_media[ 2 ] ).toBe( normalized.content_images[ 1 ] );
		} );

		test( 'detects images', () => {
			const post = {
				content: `<img src="example1.png" />
					<img src="/relativeurl.png" />
					<img src="https://google.com/images/absoluteurl.jpg"> text in the middle</img>`,
			};
			const normalized = withContentDOM( [ detectMedia ] )( post );
			expect( normalized.content_media ).toHaveLength( 3 );
			expect( normalized.content_images ).toHaveLength( 3 );
			expect( normalized.content_embeds ).toHaveLength( 0 );
		} );

		test( 'detects trusted iframes', () => {
			const post = {
				content: '<iframe width="100" height="50" src="https://embed.spotify.com"></iframe>',
			};
			const normalized = withContentDOM( [ detectMedia ] )( post );
			expect( normalized.content_embeds ).toHaveLength( 1 );

			const embed = normalized.content_embeds[ 0 ];
			expect( embed.iframe ).toBe(
				'<iframe width="100" height="50" src="https://embed.spotify.com"></iframe>'
			);
		} );

		test( 'detects youtube embed', () => {
			const post = {
				content:
					'<p><span class="embed-youtube">' +
					'<iframe src="https://YouTube.com"></iframe>' +
					'</span></p>',
			};
			const normalized = withContentDOM( [ detectMedia ] )( post );
			expect( normalized.content_embeds[ 0 ].type ).toBe( 'youtube' );
		} );

		test( 'detects vimeo embed', () => {
			const post = {
				content:
					'<div class="embed-vimeo">' + '<iframe src="https://Vimeo.com"></iframe>' + '</div>',
			};
			const normalized = withContentDOM( [ detectMedia ] )( post );
			expect( normalized.content_embeds[ 0 ].type ).toBe( 'vimeo' );
		} );

		test( 'empty content yields undefined', () => {
			const post = {
				content: '',
			};
			const normalized = withContentDOM( [ detectMedia ] )( post );
			expect( normalized.content_embeds ).toBeUndefined();
		} );

		test( 'content with no embeds yields an empty array', () => {
			const post = {
				content: '<p>foo</p>',
			};
			const normalized = withContentDOM( [ detectMedia ] )( post );
			expect( normalized.content_embeds ).toEqual( [] );
		} );

		test( 'ignores embeds from disallowed providers', () => {
			const badSrcs = [
				'http://example.com',
				'http://example.com?src=http://youtube.com',
				'http://example.com?src=http://YouTube.com',
				'http://foobar.youtube.com.example.com/',
				'http://foobaryoutube.com/',
				'https://notspotify.com/',
			];
			const badContent = badSrcs
				.map( ( src ) => '<iframe src="' + src + '"></iframe>' )
				.join( '\n' );
			const post = {
				content: badContent,
			};
			const normalized = withContentDOM( [ detectMedia ] )( post );
			expect( normalized.content_embeds ).toEqual( [] );
		} );

		test.each( [
			[ 'http://polldaddy.com/poll/8980420', 8980420 ],
			[ 'https://polldaddy.com/poll/8980420', 8980420 ],
			[ 'https://poll.fm/12345678', 12345678 ],
			[ 'https://survey.fm/12345678', 12345678 ],
		] )( 'links to embedded Crowdsignal polls', ( url, id ) => {
			const post = {
				content:
					'<a name="pd_a_8980420"></a>' +
					'<div class="PDS_Poll" id="PDI_container8980420" style="display:inline-block;"></div>' +
					'<div id="PD_superContainer"></div>' +
					'<script type="text/javascript" charset="UTF-8" src="//static.polldaddy.com/p/8980420.js"></script>' +
					`<noscript><a href="${ url }">Take Our Poll</a></noscript>`,
			};
			const normalized = withContentDOM( [ detectPolls ] )( post );
			expect( normalized.content ).toEqual(
				expect.stringContaining(
					`<p><a target="_blank" rel="external noopener noreferrer" href="https://poll.fm/${ id }">Take our poll</a></p>`
				)
			);
		} );

		test.each( [ [ 'pd-embed' ], [ 'cs-embed' ] ] )(
			'links to embedded Crowdsignal surveys',
			( className ) => {
				const post = {
					content:
						'<div class="embed-polldaddy">' +
						`<div class="${ className }" data-settings="{&quot;type&quot;:&quot;iframe&quot;,&quot;auto&quot;:true,&quot;domain&quot;:&quot;bluefuton.polldaddy.com/s/&quot;,&quot;id&quot;:&quot;what-s-your-favourite-bird&quot;}">` +
						'</div>',
				};
				const normalized = withContentDOM( [ detectSurveys ] )( post );
				expect( normalized.content ).toEqual(
					expect.stringContaining(
						'<p><a target="_blank" rel="external noopener noreferrer" href="https://bluefuton.polldaddy.com/s/what-s-your-favourite-bird">Take our survey</a></p>'
					)
				);
			}
		);

		test.each( [
			[ 'a host outside Crowdsignal', 'example.com/s/', 'a-survey' ],
			[ 'a Crowdsignal lookalike host', 'polldaddy.com.example.com/s/', 'a-survey' ],
			[ 'a Crowdsignal host in the userinfo', 'polldaddy.com@example.com/s/', 'a-survey' ],
			[ 'credentials on a Crowdsignal host', 'user:pass@example.survey.fm/', 'a-survey' ],
			[ 'an unparseable URL', 'example.survey.fm:notaport/', 'a-survey' ],
		] )( 'leaves Crowdsignal survey embeds alone when they name %s', ( _, domain, id ) => {
			const content =
				'<div class="pd-embed" data-settings="' +
				`{&quot;type&quot;:&quot;iframe&quot;,&quot;domain&quot;:&quot;${ domain }&quot;,&quot;id&quot;:&quot;${ id }&quot;}` +
				'"></div>';
			const normalized = withContentDOM( [ detectSurveys ] )( { content } );

			expect( normalized.content ).toBe( content );
		} );

		test( 'leaves Crowdsignal survey embeds alone when they carry no settings', () => {
			const content = '<div class="pd-embed"></div>';

			expect( withContentDOM( [ detectSurveys ] )( { content } ).content ).toBe( content );
		} );

		test( 'does not let Crowdsignal survey settings introduce markup', () => {
			// JSON escapes stay inert through server-side sanitization and only become quotes and
			// angle brackets once `JSON.parse` runs here. The host stays allowlisted so that the
			// survey link really does get built out of the payload.
			const domain =
				'example.survey.fm/\\u0022\\u003e\\u003cp contenteditable autofocus ' +
				'onfocus=\\u0022alert(1)\\u0022\\u003epwn\\u003c/p\\u003e\\u003ca href=\\u0022https://example.survey.fm/';
			const post = {
				content:
					'<div class="pd-embed" data-settings="' +
					`{&quot;type&quot;:&quot;iframe&quot;,&quot;domain&quot;:&quot;${ domain }&quot;,&quot;id&quot;:&quot;tail&quot;}` +
					'"></div>',
			};

			const content = domForHtml( withContentDOM( [ detectSurveys ] )( post ).content );

			expect( content.querySelectorAll( 'a' ) ).toHaveLength( 1 );
			expect( content.querySelector( '[onfocus], [autofocus], [contenteditable]' ) ).toBeNull();
			expect( content.textContent ).toBe( 'Take our survey' );
		} );

		test( 'percent-encodes Crowdsignal survey settings into the survey URL', () => {
			const id = 'a-survey\\u0022 onmouseover=\\u0022alert(1)';
			const post = {
				content:
					'<div class="pd-embed" data-settings="' +
					`{&quot;type&quot;:&quot;iframe&quot;,&quot;domain&quot;:&quot;example.survey.fm/&quot;,&quot;id&quot;:&quot;${ id }&quot;}` +
					'"></div>',
			};

			const normalized = withContentDOM( [ detectSurveys ] )( post );

			expect( normalized.content ).toEqual(
				expect.stringContaining(
					'href="https://example.survey.fm/a-survey%22%20onmouseover=%22alert(1)"'
				)
			);
		} );

		test( 'removes elements by selector', () => {
			const post = {
				content: `
					<div class="sharedaddy">sharedaddy</div>
					<script>/*hi*/</script>
					<div class="jp-relatedposts">jetpack</div>
					<div class="jp-relatedposts-headline">jetpack</div>
					<div class="mc4wp-form">a form</div>
					<div class="wpcnt">wordads</div>
					<div class="OUTBRAIN">outbrain content ads</div>
					<div class="adsbygoogle">google ads</div>
					<form><input type="text"></form>
					<input type="password">
					<select><option>nope</option></select>
					<button>hi</button>
					<textarea>noooope</textarea>
					<base href="https://example.com/">
					<meta http-equiv="refresh" content="0;url=https://example.com/">
					<link rel="stylesheet" href="https://example.com/style.css">
					`,
			};
			const normalized = withContentDOM( [ removeElementsBySelector ] )( post );
			expect( normalized.content.trim() ).toBe( '' );
		} );
	} );

	describe( 'The fancy excerpt creator', () => {
		test( 'strips empty elements, leading brs, and styling attributes', () => {
			expect(
				createBetterExcerpt( {
					content: `<br>
                <p>&nbsp;</p>
                <p class="wp-caption">caption</p>
                <p><img src="http://example.com/image.jpg"></p>
                <p align="left" style="text-align:right"><a href="http://wikipedia.org">Giraffes</a> are <br>great</p>
                <p></p>`,
				} ).better_excerpt
			).toBe( '<p>Giraffes are <br>great</p>' );
		} );

		test( 'strips leading brs even if they are nested', () => {
			expect(
				createBetterExcerpt( { content: '<p><br>deep meaning lies within</p>' } ).better_excerpt
			).toBe( '<p>deep meaning lies within</p>' );
		} );

		test( 'strips multiple leading brs even if nested', () => {
			expect(
				createBetterExcerpt( {
					content: '<p><br><br><br></p><br><p><br></p>deep meaning lies within',
				} ).better_excerpt
			).toBe( 'deep meaning lies within' );
		} );

		test( 'only trims break if there is no preceding text', () => {
			expect( createBetterExcerpt( { content: '<p>one<br>two</p>' } ).better_excerpt ).toBe(
				'<p>one<br>two</p>'
			);
		} );

		test( 'limits the excerpt to 3 elements', () => {
			expect(
				createBetterExcerpt( { content: '<p>one</p><p>two</p><p>three</p><p>four</p>' } )
					.better_excerpt
			).toBe( '<p>one</p><p>two</p><p>three</p>' );
		} );

		test( 'limits the excerpt to 3 elements after trimming', () => {
			expect(
				createBetterExcerpt( {
					content: '<br /><p></p><p>one</p><p>two</p><p></p><br><p>three</p><p>four</p><br><p></p>',
				} ).better_excerpt
			).toBe( '<p>one</p><p>two</p><br>' );
		} );

		test( 'removes style tags', () => {
			expect(
				createBetterExcerpt( { content: '<style>#foo{ color: blue; }</style><p>hi there</p>' } )
					.better_excerpt
			).toBe( '<p>hi there</p>' );
		} );

		test( 'builds the content without html', () => {
			const post = { content: '<style>#foo{ color: blue; }</style><p>hi there</p>' };
			const normalized = createBetterExcerpt( post );
			expect( normalized.content_no_html ).toBe( 'hi there' );
		} );

		test( 'strips attributes from the elements it keeps', () => {
			expect(
				createBetterExcerpt( {
					content:
						'<p contenteditable autofocus onfocus="alert(1)" class="intro" id="first">one</p>' +
						'<p>two<br onload="alert(2)"><sup title="nope">3</sup></p>',
				} ).better_excerpt
			).toBe( '<p>one</p><p>two<br><sup>3</sup></p>' );
		} );

		test( 'keeps the attributes that still direct how the excerpt reads', () => {
			// An excerpt is rendered as one block, so a paragraph that does not carry its own
			// direction is laid out by the majority script of the whole thing.
			expect(
				createBetterExcerpt( {
					content: '<p dir="rtl" lang="he" class="intro" onclick="alert(1)">one</p>',
				} ).better_excerpt
			).toBe( '<p dir="rtl" lang="he">one</p>' );
		} );
	} );

	describe( 'removeEventHandlers', () => {
		test( 'removes event handler attributes', () => {
			const post = {
				content:
					'<p onclick="alert(1)" ONMOUSEOVER="alert(2)" class="keep">hi</p>' +
					'<img src="https://example.com/a.jpg" onerror="alert(3)">',
			};
			const normalized = withContentDOM( [ removeEventHandlers ] )( post );

			expect( normalized.content ).toBe(
				'<p class="keep">hi</p><img src="https://example.com/a.jpg">'
			);
		} );
	} );

	describe( 'externalLinkParagraph', () => {
		test( 'keeps the label as text rather than markup', () => {
			const paragraph = externalLinkParagraph(
				'https://example.survey.fm/a-survey',
				'<img src="x" onerror="alert(1)">'
			);

			expect( paragraph.children ).toHaveLength( 1 );
			expect( paragraph.querySelector( 'img' ) ).toBeNull();
			expect( paragraph.textContent ).toBe( '<img src="x" onerror="alert(1)">' );
		} );

		test( 'keeps the URL inside the href attribute', () => {
			const paragraph = externalLinkParagraph(
				'https://example.survey.fm/a-survey" onmouseover="alert(1)',
				'Take our survey'
			);

			expect( paragraph.querySelectorAll( 'a' ) ).toHaveLength( 1 );
			expect( paragraph.querySelector( '[onmouseover]' ) ).toBeNull();
			expect( paragraph.firstChild.getAttribute( 'href' ) ).toBe(
				'https://example.survey.fm/a-survey" onmouseover="alert(1)'
			);
		} );
	} );

	describe( 'Jetpack Carousel Linker', () => {
		test( 'never turns a permalink that is not http(s) into an href', () => {
			// linkJetpackCarousels skips the gallery rather than rewriting it, so the per-image
			// links keep working. makeContentLinksSafe runs after it in the real pipeline and is
			// the backstop should a later rule ever build such an href anyway.
			const post = {
				content:
					'<div class="tiled-gallery" data-carousel-extra="{&quot;permalink&quot;:&quot;javascript:alert(1)&quot;}">' +
					'<div class="tiled-gallery-item"><a href="https://example.com/foo/bar/">' +
					'<img src="https://example.com/foo/bar/img/" data-attachment-id="500" />' +
					'</a></div></div>',
			};
			const normalized = withContentDOM( [ linkJetpackCarousels, makeContentLinksSafe ] )( post );
			const dom = domForHtml( normalized.content );

			expect( dom.querySelector( '.tiled-gallery-item a' ).getAttribute( 'href' ) ).toBe(
				'https://example.com/foo/bar/'
			);
			expect( dom.querySelector( '[href^="javascript:"]' ) ).toBeNull();
		} );

		test( 'should fix links to jetpack carousels', () => {
			const source = `
				<div class="tiled-gallery"
					data-carousel-extra="{&quot;permalink&quot;:&quot;https:\\/\\/example.com\\/foo\\/&quot;}">
					<div class="gallery-row">
						<div class="gallery-group">
							<div class="tiled-gallery-item">
								<a href="https://example.com/foo/bar/">
									<img
										src="https://example.com/foo/bar/img/"
										data-attachment-id="500"
									/>
								</a>
							</div>
						</div>
					</div>
				</div>
			`;
			const expected = `
				<div class="tiled-gallery" data-carousel-extra="{&quot;permalink&quot;:&quot;https:\\/\\/example.com\\/foo\\/&quot;}">
					<div class="gallery-row">
						<div class="gallery-group">
							<div class="tiled-gallery-item">
								<a href="https://example.com/foo/#jp-carousel-500" target="_blank">
									<img src="https://example.com/foo/bar/img/" data-attachment-id="500">
								</a>
							</div>
						</div>
					</div>
				</div>
			`;
			const normalized = withContentDOM( [ linkJetpackCarousels ] )( { content: source } );
			expect( normalized.content.trim() ).toEqual( expected.trim() );
		} );

		test( 'should leave links alone when the permalink is not a web address', () => {
			const source = `
				<div class="tiled-gallery"
					data-carousel-extra="{&quot;permalink&quot;:&quot;javascript:alert(1)//&quot;}">
					<div class="tiled-gallery-item">
						<a href="https://example.com/foo/bar/">
							<img src="https://example.com/foo/bar/img/" data-attachment-id="500" />
						</a>
					</div>
				</div>
			`;
			const normalized = withContentDOM( [ linkJetpackCarousels ] )( { content: source } );
			expect( normalized.content ).toContain( 'href="https://example.com/foo/bar/"' );
			expect( normalized.content ).not.toContain( 'href="javascript:' );
		} );
	} );
} );
