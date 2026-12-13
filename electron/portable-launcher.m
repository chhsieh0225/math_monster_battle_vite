#import <Cocoa/Cocoa.h>
#import <CommonCrypto/CommonDigest.h>
#include <fcntl.h>
#include <sys/file.h>
#include <unistd.h>

static NSString *const GameName = @"Math Monster Brawl.app";
static NSString *const GameID = @"com.mathmonster.battle";

static NSError *Failure(NSString *message) {
  return [NSError errorWithDomain:@"MathMonsterLauncher" code:1
                        userInfo:@{NSLocalizedDescriptionKey: message}];
}

static BOOL Run(NSString *program, NSArray<NSString *> *args, NSError **error) {
  NSTask *task = [NSTask new]; task.executableURL = [NSURL fileURLWithPath:program]; task.arguments = args;
  NSPipe *pipe = [NSPipe pipe]; task.standardOutput = pipe; task.standardError = pipe;
  if (![task launchAndReturnError:error]) return NO;
  NSData *output = [pipe.fileHandleForReading readDataToEndOfFile]; [task waitUntilExit];
  if (task.terminationStatus == 0) return YES;
  *error = Failure([[NSString alloc] initWithData:output encoding:NSUTF8StringEncoding] ?: @"Runtime verification failed.");
  return NO;
}

static NSString *HashFile(NSURL *url, NSError **error) {
  NSInputStream *stream = [NSInputStream inputStreamWithURL:url]; [stream open];
  CC_SHA256_CTX ctx; CC_SHA256_Init(&ctx);
  uint8_t buffer[65536]; NSInteger count;
  while ((count = [stream read:buffer maxLength:sizeof(buffer)]) > 0) CC_SHA256_Update(&ctx, buffer, (CC_LONG)count);
  if (count < 0) { *error = stream.streamError; [stream close]; return nil; }
  [stream close]; unsigned char digest[CC_SHA256_DIGEST_LENGTH]; CC_SHA256_Final(digest, &ctx);
  NSMutableString *hash = [NSMutableString string];
  for (unsigned i = 0; i < sizeof(digest); i++) [hash appendFormat:@"%02x", digest[i]];
  return hash;
}

static BOOL ValidHash(id value) {
  return [value isKindOfClass:NSString.class] && [value length] == 64
    && [value rangeOfCharacterFromSet:[[NSCharacterSet characterSetWithCharactersInString:@"0123456789abcdef"] invertedSet]].location == NSNotFound;
}

static NSURL *PrepareRuntime(NSError **error) {
  NSFileManager *fm = NSFileManager.defaultManager;
  NSString *hash = [NSBundle.mainBundle objectForInfoDictionaryKey:@"MMBRuntimeSHA256"];
  if (!ValidHash(hash)) { *error = Failure(@"The app's runtime manifest is invalid. Please replace the app."); return nil; }
  NSURL *cache = [[fm URLsForDirectory:NSCachesDirectory inDomains:NSUserDomainMask].firstObject
    URLByAppendingPathComponent:@"com.mathmonster.battle/portable" isDirectory:YES];
  if (![fm createDirectoryAtURL:cache withIntermediateDirectories:YES attributes:@{NSFilePosixPermissions: @0700} error:error]) return nil;
  int lock = open([[cache URLByAppendingPathComponent:@".launch-lock"].path fileSystemRepresentation], O_CREAT | O_RDWR | O_NOFOLLOW, 0600);
  if (lock < 0 || flock(lock, LOCK_EX) != 0) {
    if (lock >= 0) close(lock);
    *error = Failure(@"Cannot prepare the local runtime cache. Please try again."); return nil;
  }
  NSURL *folder = [cache URLByAppendingPathComponent:hash isDirectory:YES];
  NSURL *runtime = [folder URLByAppendingPathComponent:GameName isDirectory:YES];
  NSURL *result = nil;
  @try {
    for (NSRunningApplication *app in [NSRunningApplication runningApplicationsWithBundleIdentifier:GameID]) {
      if (![app.bundleURL.path isEqualToString:runtime.path]) {
        *error = Failure(@"Please close the older Math Monster Brawl window, then open this app again."); return nil;
      }
    }
    NSError *verifyError = nil;
    if ([fm fileExistsAtPath:runtime.path] && Run(@"/usr/bin/codesign", @[@"--verify", @"--deep", @"--strict", runtime.path], &verifyError)) return runtime;

    NSURL *payload = [NSBundle.mainBundle URLForResource:@"runtime" withExtension:@"zip"];
    NSString *actual = payload ? HashFile(payload, error) : nil;
    if (![actual isEqualToString:hash]) {
      if (!*error) *error = Failure(@"The runtime is incomplete. Wait for Dropbox to finish downloading this app, or replace it with a fresh copy.");
      return nil;
    }
    NSURL *stage = [cache URLByAppendingPathComponent:[@".prepare-" stringByAppendingString:NSUUID.UUID.UUIDString] isDirectory:YES];
    if (![fm createDirectoryAtURL:stage withIntermediateDirectories:NO attributes:@{NSFilePosixPermissions: @0700} error:error]) return nil;
    @try {
      if (!Run(@"/usr/bin/ditto", @[@"-x", @"-k", payload.path, stage.path], error)) return nil;
      NSURL *candidate = [stage URLByAppendingPathComponent:GameName isDirectory:YES];
      if (!Run(@"/usr/bin/codesign", @[@"--verify", @"--deep", @"--strict", candidate.path], error)) return nil;
      if ([fm fileExistsAtPath:folder.path] && ![fm removeItemAtURL:folder error:error]) return nil;
      if (![fm moveItemAtURL:stage toURL:folder error:error]) return nil;
      [hash writeToURL:[folder URLByAppendingPathComponent:@".runtime-receipt"] atomically:YES encoding:NSUTF8StringEncoding error:NULL];
      result = runtime;
    } @finally {
      if ([fm fileExistsAtPath:stage.path]) [fm removeItemAtURL:stage error:NULL];
    }
  } @finally { flock(lock, LOCK_UN); close(lock); }
  return result;
}

static void PruneOldRuntimes(NSURL *runtime) {
  NSFileManager *fm = NSFileManager.defaultManager;
  NSURL *current = runtime.URLByDeletingLastPathComponent, *cache = current.URLByDeletingLastPathComponent;
  for (NSURL *folder in [fm contentsOfDirectoryAtURL:cache includingPropertiesForKeys:nil options:NSDirectoryEnumerationSkipsHiddenFiles error:NULL]) {
    NSString *name = folder.lastPathComponent;
    if (!ValidHash(name) || [folder isEqual:current]) continue;
    NSNumber *link = nil; [folder getResourceValue:&link forKey:NSURLIsSymbolicLinkKey error:NULL];
    if (link.boolValue) continue;
    NSString *receipt = [NSString stringWithContentsOfURL:[folder URLByAppendingPathComponent:@".runtime-receipt"] encoding:NSUTF8StringEncoding error:NULL];
    if (![receipt isEqualToString:name]) continue;
    BOOL running = NO;
    for (NSRunningApplication *app in [NSRunningApplication runningApplicationsWithBundleIdentifier:GameID]) {
      if ([app.bundleURL.path hasPrefix:[folder.path stringByAppendingString:@"/"]]) running = YES;
    }
    if (!running) [fm removeItemAtURL:folder error:NULL];
  }
}

@interface LauncherDelegate : NSObject <NSApplicationDelegate>
@end
@implementation LauncherDelegate
- (void)showError:(NSError *)error {
  [NSApp activateIgnoringOtherApps:YES];
  NSAlert *alert = [NSAlert new]; alert.messageText = @"Math Monster Brawl could not start";
  alert.informativeText = error.localizedDescription ?: @"Please replace the app and try again.";
  [alert addButtonWithTitle:@"OK"]; [alert runModal]; [NSApp terminate:nil];
}
- (void)applicationDidFinishLaunching:(NSNotification *)notification {
  (void)notification;
  dispatch_async(dispatch_get_global_queue(QOS_CLASS_USER_INITIATED, 0), ^{
    NSError *error = nil; NSURL *runtime = PrepareRuntime(&error);
    dispatch_async(dispatch_get_main_queue(), ^{
      if (!runtime) { [self showError:error]; return; }
      NSWorkspaceOpenConfiguration *config = [NSWorkspaceOpenConfiguration configuration];
      config.activates = YES; config.addsToRecentItems = NO;
      [NSWorkspace.sharedWorkspace openApplicationAtURL:runtime configuration:config
        completionHandler:^(NSRunningApplication *app, NSError *launchError) {
          dispatch_async(dispatch_get_main_queue(), ^{
            if (!app || launchError) [self showError:launchError];
            else {
              dispatch_async(dispatch_get_global_queue(QOS_CLASS_UTILITY, 0), ^{
                PruneOldRuntimes(runtime);
                dispatch_async(dispatch_get_main_queue(), ^{ [NSApp terminate:nil]; });
              });
            }
          });
        }];
    });
  });
}
@end

int main(void) {
  @autoreleasepool {
    NSApplication *app = NSApplication.sharedApplication;
    LauncherDelegate *delegate = [LauncherDelegate new]; app.delegate = delegate;
    [app setActivationPolicy:NSApplicationActivationPolicyAccessory]; [app run];
  }
  return 0;
}
