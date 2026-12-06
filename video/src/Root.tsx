import React from "react";
import { Composition } from "remotion";
import "./theme";
import { Video } from "./Video";
import { TOTAL } from "./timeline";
import { ArchitectureStill } from "./scenes/s06_arch";
import { FeedPost, StoryPost } from "./promo";
import { StanleyChat } from "./stanleychat";
import { Thumbnail } from "./thumbnail";

export const Root: React.FC = () => (
  <>
    <Composition id="VibeRater" component={Video} durationInFrames={TOTAL} fps={30} width={1920} height={1080} defaultProps={{ vertical: false }} />
    <Composition id="VibeRaterVertical" component={Video} durationInFrames={TOTAL} fps={30} width={1080} height={1920} defaultProps={{ vertical: true }} />
    <Composition id="StoryPost" component={StoryPost} durationInFrames={1} fps={30} width={1080} height={1920} />
    <Composition id="FeedPost" component={FeedPost} durationInFrames={1} fps={30} width={1080} height={1350} />
    <Composition id="StanleyChat" component={StanleyChat} durationInFrames={1} fps={30} width={1000} height={535} />
    <Composition id="Thumbnail" component={Thumbnail} durationInFrames={1} fps={30} width={1280} height={720} />
    <Composition id="Architecture" component={ArchitectureStill} durationInFrames={1} fps={30} width={1920} height={1080} />
  </>
);
