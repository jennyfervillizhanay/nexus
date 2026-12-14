import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';
export default defineConfig({root:'frontend',plugins:[react()],server:{port:Number(process.env.WEB_PORT||5195),strictPort:true,proxy:{'/api':{target:process.env.API_TARGET||'http://127.0.0.1:8095'}}},build:{outDir:'../dist/frontend',emptyOutDir:true},preview:{host:'127.0.0.1',port:5195}});
