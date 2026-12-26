const path = require('path');
const fs = require('fs');
const HtmlWebpackPlugin = require('html-webpack-plugin');

// Copies the project's media/ folder into dist/media after each build,
// so files placed there can be loaded by the app at runtime.
class CopyMediaPlugin {
  apply(compiler) {
    compiler.hooks.afterEmit.tap('CopyMediaPlugin', () => {
      const from = path.resolve(__dirname, 'media');
      if (!fs.existsSync(from)) return;
      fs.cpSync(from, path.resolve(compiler.options.output.path, 'media'), { recursive: true });
    });
  }
}

module.exports = {
  entry: './src/index.jsx',
  output: {
    path: path.resolve(__dirname, 'dist'),
    filename: 'renderer.js',
    clean: true,
  },
  target: 'web',
  module: {
    rules: [
      {
        test: /\.jsx?$/,
        exclude: /node_modules/,
        use: {
          loader: 'babel-loader',
          options: {
            presets: ['@babel/preset-env', '@babel/preset-react'],
          },
        },
      },
      {
        test: /\.css$/,
        use: ['style-loader', 'css-loader', 'postcss-loader'],
      },
    ],
  },
  resolve: {
    extensions: ['.js', '.jsx'],
  },
  plugins: [
    new CopyMediaPlugin(),
    new HtmlWebpackPlugin({
      template: './src/index.html',
    }),
  ],
  devServer: {
    port: 8080,
    hot: true,
    static: path.join(__dirname, 'dist'),
    headers: {
      'Access-Control-Allow-Origin': '*',
    },
  },
};