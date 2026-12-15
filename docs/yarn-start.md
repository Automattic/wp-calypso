# Understanding `yarn start`

<!--

In order to update the diagram:

- Navigate to the below link `Link to the online version here`
- Edit the diagram in the `Code` tab
- At the bottom, expand the `Actions` section
- Click on `Copy Markdown`
- Paste the result below
- Update the `Link to the online version here` with the URL of the online diagram

- Alternatively, the diagram can be exported as a PNG file by clicking on `Download PNG` in the `Actions` section, use it as an image, and only update the `yarn-start.md` file
-->

This is a graphical representation of the commands being executed when you run `yarn start`:

## Diagram

[![](https://mermaid.ink/img/pako:eNptVE1z0zAQ_SsecajDxHH8UcfxAaYFZihQYAZO1D3IkhyLKpJGkpuGTv87ayspSah9sXffe_tWK-kREUUZqtDKYN0FPy8DeGpp3VawYKNJ0HIhqlftsp1aZ9Qdq15lWbb7jjacuq7K9UMth_ci3GIjA-uwcZMoenMZko6Ru0BCieCeGcuVnPgCF5B-F46JDRNErdnstz3IbU3jxUwvg6bngh4l7UF2LBcdYoDsJeyJxoB1nJzCiD0FRhA6Qn0MIRfpILLBmUdQdk8VsdXrsyPg1T-gx1lmoPW9rOBMuoi3kTbqwK4F5qeQKL3dWQycCnTfCDD7DPjsAV4jFryJB21OYA7K3DFz8gsLeqoCXYHOl_96gfjQRy2vIA2rduh8HyVchy82UcvRHWyWm5sNazSGiUcRUbLlq73ZXXzmo7Nh7mDv9nbHbSzRpxPw1auh5WitaC-YHUsRHUVXNvgOpd8C9dpvoobLeIQOlnriYKftWcPGAiL4PyJ-PermJcS3HUJguerxitmhZSZxIxgd19MOAwdLYRjWyNsYCLG3DnVrNJlM_NnwL5qiNTNrzCkcucdawviR69ia1aiCT8pa3AtXo1o-AbTXFDv2gXKnDKpaLCybItw79WMrCaqc6dke9J5jOMHrZ5RQmDIgPSK31eP55taBpB_AEO-NgHDnnLZVHA_p2Yq7rm9gSOvYctrBserul0VcpEWJ04wViwyfZxklTbIs2zRPWrqYJylGT09TpLEcVB9QlS5naZrMizItF3BXZMkUbVGVLGbpcr7Mz_OyLOeLZVoC6Y9SYDmZzfNinieQKfJFXgCBjT1f-6tpvKHGCr9G_Nji01-O8pMe?type=png)](https://mermaid.live/edit#pako:eNptVE1z0zAQ_SsecajDxHH8UcfxAaYFZihQYAZO1D3IkhyLKpJGkpuGTv87ayspSah9sXffe_tWK-kREUUZqtDKYN0FPy8DeGpp3VawYKNJ0HIhqlftsp1aZ9Qdq15lWbb7jjacuq7K9UMth_ci3GIjA-uwcZMoenMZko6Ru0BCieCeGcuVnPgCF5B-F46JDRNErdnstz3IbU3jxUwvg6bngh4l7UF2LBcdYoDsJeyJxoB1nJzCiD0FRhA6Qn0MIRfpILLBmUdQdk8VsdXrsyPg1T-gx1lmoPW9rOBMuoi3kTbqwK4F5qeQKL3dWQycCnTfCDD7DPjsAV4jFryJB21OYA7K3DFz8gsLeqoCXYHOl_96gfjQRy2vIA2rduh8HyVchy82UcvRHWyWm5sNazSGiUcRUbLlq73ZXXzmo7Nh7mDv9nbHbSzRpxPw1auh5WitaC-YHUsRHUVXNvgOpd8C9dpvoobLeIQOlnriYKftWcPGAiL4PyJ-PermJcS3HUJguerxitmhZSZxIxgd19MOAwdLYRjWyNsYCLG3DnVrNJlM_NnwL5qiNTNrzCkcucdawviR69ia1aiCT8pa3AtXo1o-AbTXFDv2gXKnDKpaLCybItw79WMrCaqc6dke9J5jOMHrZ5RQmDIgPSK31eP55taBpB_AEO-NgHDnnLZVHA_p2Yq7rm9gSOvYctrBserul0VcpEWJ04wViwyfZxklTbIs2zRPWrqYJylGT09TpLEcVB9QlS5naZrMizItF3BXZMkUbVGVLGbpcr7Mz_OyLOeLZVoC6Y9SYDmZzfNinieQKfJFXgCBjT1f-6tpvKHGCr9G_Nji01-O8pMe)

## Mermaid Diagram

```mermaid
graph TB
style wpc fill:#f9f,stroke:#333,stroke-width:4px


A(yarn start)-->B(check node version)
A-->C(node welcome.js)
A-->yrb(yarn run build)
A-->yrsb(yarn run start-build)
yrb-->yrbs(yarn run build static)
yrb-->yrbcss(yarn run build-css)
yrb-->I(run-p -s build-server build-client-if-prod)
yrbs-->J(copy static to public)
yrbs-->K(copy client/lib/service-worker/service-worker.js to public)
yrbcss-->L(run-p -s 'build-css:*')
I-->bs(build-server)
I-->bcip(build-client-if-prod)
bs-->wpc[[webpack --config client/webpack.config.node.js]]
bs-->bscp(yarn run build-server:copy-modules)
bscp--Is Prod?-->M(node bin/copy-production-modules.js)
bcip--Is Prod?-->N(build-client)
bcip--Is Prod?-->O(build-languages-if-enabled)
yrsb-->nbs((("node build/server.js")))

```

[Link to the online version here](https://mermaid.live/edit#pako:eNptVE1z0zAQ_SsecajDxHH8UcfxAaYFZihQYAZO1D3IkhyLKpJGkpuGTv87ayspSah9sXffe_tWK-kREUUZqtDKYN0FPy8DeGpp3VawYKNJ0HIhqlftsp1aZ9Qdq15lWbb7jjacuq7K9UMth_ci3GIjA-uwcZMoenMZko6Ru0BCieCeGcuVnPgCF5B-F46JDRNErdnstz3IbU3jxUwvg6bngh4l7UF2LBcdYoDsJeyJxoB1nJzCiD0FRhA6Qn0MIRfpILLBmUdQdk8VsdXrsyPg1T-gx1lmoPW9rOBMuoi3kTbqwK4F5qeQKL3dWQycCnTfCDD7DPjsAV4jFryJB21OYA7K3DFz8gsLeqoCXYHOl_96gfjQRy2vIA2rduh8HyVchy82UcvRHWyWm5sNazSGiUcRUbLlq73ZXXzmo7Nh7mDv9nbHbSzRpxPw1auh5WitaC-YHUsRHUVXNvgOpd8C9dpvoobLeIQOlnriYKftWcPGAiL4PyJ-PermJcS3HUJguerxitmhZSZxIxgd19MOAwdLYRjWyNsYCLG3DnVrNJlM_NnwL5qiNTNrzCkcucdawviR69ia1aiCT8pa3AtXo1o-AbTXFDv2gXKnDKpaLCybItw79WMrCaqc6dke9J5jOMHrZ5RQmDIgPSK31eP55taBpB_AEO-NgHDnnLZVHA_p2Yq7rm9gSOvYctrBserul0VcpEWJ04wViwyfZxklTbIs2zRPWrqYJylGT09TpLEcVB9QlS5naZrMizItF3BXZMkUbVGVLGbpcr7Mz_OyLOeLZVoC6Y9SYDmZzfNinieQKfJFXgCBjT1f-6tpvKHGCr9G_Nji01-O8pMe)

## `yarn start:vite`

`yarn start:vite` is an opt-in alternative to `yarn start` that serves the client with Vite in place of webpack. `yarn start-dashboard:vite`, `yarn start-jetpack-cloud:vite` and `yarn start-a8c-for-agencies:vite` do the same for `yarn start-dashboard`, `yarn start-jetpack-cloud` and `yarn start-a8c-for-agencies`. It's ready in seconds and uses much less memory. See [Vite dev server](vite.md) for how to run it and the known differences from `yarn start`.
