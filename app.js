import { Client } from "@gradio/client";

// Fetch the specific person image
const personImageResponse = await fetch("https://i0.wp.com/pixahive.com/wp-content/uploads/2021/03/A-boy-pose-on-road-365332-pixahive.jpg");
const personImage = await personImageResponse.blob();

// Fetch the specific cloth image
const clothImageResponse = await fetch("https://synopsis-communist-common-highest.trycloudflare.com/file=/tmp/gradio/fd74b6db0fea913db3a18e4a154d4035c0149c9250f7e1335dbd6077c0318064/21514384_52353349_1000.jpg");
const clothImage = await clothImageResponse.blob();
						
const client = await Client.connect("https://synopsis-communist-common-highest.trycloudflare.com/");
const result = await client.predict("/submit_function", { 		
		person_image: {"background":personImage,"layers":[],"composite":null}, 
				cloth_image: clothImage, 		
		cloth_type: "upper", 		
		num_inference_steps: 40, 		
		guidance_scale: 2.5, 		
		seed: 5, 		
		show_type: "result only", 
});

console.log(result.data);
