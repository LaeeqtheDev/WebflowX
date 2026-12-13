import { v, ConvexError } from "convex/values"
import { auth } from "./auth";
import { mutation, query } from "./_generated/server";
import { assertPhoto } from "./files";

export const current = query({
    args:{},
    handler: async (ctx) => {
        const userId = await auth.getUserId(ctx);
        
        if(userId === null) {
            return null;
        }
        return await ctx.db.get(userId);
    }
})

// Everyone edits only their own profile.
export const updateProfile = mutation({
    args: {
        name: v.optional(v.string()),
        title: v.optional(v.string()),
        bio: v.optional(v.string()),
        // photo uploaded to storage first, or removeImage to go back to initials
        imageStorageId: v.optional(v.id("_storage")),
        removeImage: v.optional(v.boolean()),
        emailNotifications: v.optional(v.boolean()),
        pushNotifications: v.optional(v.boolean()),
        toastNotifications: v.optional(v.boolean()),
        notificationSound: v.optional(v.boolean()),
    },
    handler: async (ctx, args) => {
        const userId = await auth.getUserId(ctx)
        if (!userId) throw new ConvexError("Please sign in")

        const patch: { name?: string; title?: string; bio?: string; image?: string; emailNotifications?: boolean; pushNotifications?: boolean; toastNotifications?: boolean; notificationSound?: boolean } = {}
        if (args.emailNotifications !== undefined) patch.emailNotifications = args.emailNotifications
        if (args.pushNotifications !== undefined) patch.pushNotifications = args.pushNotifications
        if (args.toastNotifications !== undefined) patch.toastNotifications = args.toastNotifications
        if (args.notificationSound !== undefined) patch.notificationSound = args.notificationSound
        if (args.name !== undefined) {
            const name = args.name.trim().replace(/\s+/g, " ")
            if (!name) throw new ConvexError("Name can't be empty")
            if (name.length > 60) throw new ConvexError("Name can be at most 60 characters")
            patch.name = name
        }
        if (args.title !== undefined) patch.title = args.title.trim().slice(0, 80)
        if (args.bio !== undefined) patch.bio = args.bio.trim().slice(0, 300)
        if (args.imageStorageId) {
            await assertPhoto(ctx, args.imageStorageId, userId)
            const url = await ctx.storage.getUrl(args.imageStorageId)
            if (!url) throw new ConvexError("Couldn't read the uploaded photo")
            patch.image = url
        }
        await ctx.db.patch(userId, {
            ...patch,
            ...(args.removeImage && !args.imageStorageId ? { image: undefined } : {}),
        })
        return userId
    },
})


// Each member picks their own appearance; it is stored on their account and follows them across devices.
export const setTheme = mutation({
    args: {
        theme: v.union(
            v.literal("light"), v.literal("dark"), v.literal("system"),
            v.literal("snow"), v.literal("ash"), v.literal("onyx"), v.literal("midnight"), v.literal("forest"),
        ),
    },
    handler: async (ctx, args) => {
        const userId = await auth.getUserId(ctx)
        if (!userId) throw new ConvexError("Please sign in")
        await ctx.db.patch(userId, { theme: args.theme })
        return args.theme
    },
})

// Accent colour, message density, text size and reduced motion. Same idea as the theme: saved on the account.
export const setLook = mutation({
    args: {
        accent: v.union(v.literal("ember"), v.literal("ocean"), v.literal("violet"), v.literal("emerald"), v.literal("rose"), v.literal("teal"), v.literal("gold"), v.literal("slate")),
        density: v.union(v.literal("cozy"), v.literal("compact")),
        fontScale: v.union(v.literal(90), v.literal(100), v.literal(112), v.literal(125)),
        reducedMotion: v.boolean(),
    },
    handler: async (ctx, args) => {
        const userId = await auth.getUserId(ctx)
        if (!userId) throw new ConvexError("Please sign in")
        await ctx.db.patch(userId, { look: args })
        return args
    },
})
